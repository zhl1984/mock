import {
  compareAndSwapMockStorage,
  readMockStorage,
  writeMockStorage,
} from "@/api/mock-storage";
import { getCreatedProjectDesignDetail } from "@/api/project-design";
import type {
  JsonValue,
  LlmImageConfig,
  LlmImageProject,
  LlmPublishedResult,
  LlmWorkbenchContext,
} from "./types";
import {
  createProjectExecution,
  decideTask,
  findLlmTask,
  generatePending,
  markSampleReviewed,
  reviseSample,
  updateConfiguration,
} from "./domain";
import { llmError } from "./messages";
import { generateWorkflowPending } from "./workflow-generation";
import { resolveImageWorkbench } from "./workbench-binding";
export * from "./types";
export * from "./defaults";
export * from "./mapping";
export * from "./models";
export * from "./system-config";
export * from "./prompt-preview";
export { requiredReviewSamples } from "./domain";

const STORAGE_KEY = "llm-image-projects-v2";
interface Snapshot {
  projects: LlmImageProject[];
}

/** 校验存储记录的主要结构；未知/损坏文件报错，不回填假成功状态。 */
function isSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Record<string, unknown>;
  return (
    Array.isArray(snapshot.projects) &&
    snapshot.projects.every((value: unknown) => {
      if (!value || typeof value !== "object") return false;
      const p = value as Record<string, unknown>;
      if (
        typeof p.projectCode !== "string" ||
        typeof p.projectName !== "string" ||
        typeof p.datasetId !== "number" ||
        typeof p.revision !== "number" ||
        typeof p.configVersion !== "number" ||
        typeof p.gateOpen !== "boolean" ||
        !Array.isArray(p.tasks) ||
        !Array.isArray(p.published) ||
        !Array.isArray(p.events) ||
        !p.config ||
        typeof p.config !== "object"
      )
        return false;
      const config = p.config as Record<string, unknown>;
      return (
        Array.isArray(config.samples) &&
        typeof config.prompt === "string" &&
        p.tasks.every((task: unknown) => {
          if (!task || typeof task !== "object") return false;
          const row = task as Record<string, unknown>;
          return (
            typeof row.id === "string" &&
            typeof row.annotationTaskId === "string" &&
            Array.isArray(row.samples) &&
            Array.isArray(row.reviewTaskIds) &&
            Array.isArray(row.reviewedSampleIds) &&
            Array.isArray(row.rejectedSampleIds) &&
            Array.isArray(row.completedLevels)
          );
        })
      );
    })
  );
}

/** 只通过mock-storage读取新业务快照，首次使用允许空项目集合。 */
async function readSnapshot(): Promise<Snapshot> {
  return structuredClone(
    (await readMockStorage(STORAGE_KEY, isSnapshot)) ?? { projects: [] },
  );
}

/** 原项目详情保留配置引用；任务首次访问时创建真实成员快照并自动执行试标。 */
export async function getLlmProject(
  projectCode: string,
): Promise<LlmImageProject | null> {
  const snapshot = await readSnapshot();
  const found = snapshot.projects.find((p) => p.projectCode === projectCode);
  if (found) return structuredClone(found);
  const detail = await getCreatedProjectDesignDetail(projectCode);
  if (!detail?.llmImage) return null;
  const project = createProjectExecution(
    projectCode,
    detail.projectName,
    detail.datasetId,
    detail.llmImage,
    detail.batchSize,
  );
  generatePending(project);
  snapshot.projects.push(project);
  // 首次创建记录没有旧快照；已有记录使用CAS，防止覆盖另一标签刚创建的项目。
  const saved = await readMockStorage(STORAGE_KEY, isSnapshot);
  if (saved) {
    if (saved.projects.some((p) => p.projectCode === projectCode))
      return getLlmProject(projectCode);
    const next = structuredClone(saved);
    next.projects.push(project);
    if (!(await compareAndSwapMockStorage(STORAGE_KEY, saved, next)))
      throw llmError("conflict");
  } else await writeMockStorage(STORAGE_KEY, snapshot);
  return structuredClone(project);
}

/** 所有修改先恢复当前快照再原子写入，冲突时保留调用方草稿。 */
async function mutate(
  projectCode: string,
  action: (project: LlmImageProject) => void | Promise<void>,
  expectedRevision?: number,
): Promise<LlmImageProject> {
  if (!(await getLlmProject(projectCode))) throw llmError("unavailable");
  const previous = await readSnapshot(),
    next = structuredClone(previous);
  const project = next.projects.find((p) => p.projectCode === projectCode);
  if (!project) throw llmError("unavailable");
  if (expectedRevision !== undefined && project.revision !== expectedRevision)
    throw llmError("conflict");
  await action(project);
  project.revision += 1;
  if (!(await compareAndSwapMockStorage(STORAGE_KEY, previous, next)))
    throw llmError("conflict");
  return structuredClone(project);
}

/** 工作台严格按当前项目、任务及样本匹配，不把查询参数当作模式授权。 */
export async function getLlmWorkbenchContext(
  projectCode: string,
  taskId: string,
  sampleId?: string,
): Promise<LlmWorkbenchContext> {
  const project = await getLlmProject(projectCode);
  if (!project) throw llmError("unavailable");
  const task = findLlmTask(project, taskId);
  const sample = sampleId
    ? task.samples.find((s) => s.id === sampleId)
    : task.samples[0];
  if (!sample) throw llmError("unavailable");
  const levelIndex = task.reviewTaskIds.indexOf(taskId);
  const reviewLevel = levelIndex >= 0 ? levelIndex + 1 : undefined;
  const binding = resolveImageWorkbench(
    project.config,
    reviewLevel !== undefined,
  );
  const canEdit =
    reviewLevel !== undefined
      ? binding.mode === "review-edit" &&
        task.status === "review" &&
        reviewLevel === task.reviewLevel
      : task.status === "rework";
  return {
    project,
    task,
    sample,
    ...binding,
    reviewLevel,
    canEdit,
    reviewed: task.reviewedSampleIds.includes(sample.id),
  };
}

/** 保存完整当前JSON，重新解析并记录人工变更；模型raw永不覆盖。 */
export async function saveLlmSampleResult(
  projectCode: string,
  taskId: string,
  sampleId: string,
  value: JsonValue,
  expectedRevision?: number,
): Promise<LlmImageProject> {
  return mutate(
    projectCode,
    (project) => reviseSample(project, taskId, sampleId, value, "当前质检人员"),
    expectedRevision,
  );
}

/** 保存本级单样本结论；通过不自动等同于整个任务通过。 */
export async function reviewLlmSample(
  projectCode: string,
  taskId: string,
  sampleId: string,
  decision: "pass" | "reject",
  reason?: string,
  expectedRevision?: number,
): Promise<LlmImageProject> {
  return mutate(
    projectCode,
    (project) =>
      markSampleReviewed(project, taskId, sampleId, decision, reason),
    expectedRevision,
  );
}

/** 保存任务级结论后自动执行刚放行的普通任务，保持真实关联与多级审核。 */
export async function decideLlmTask(
  projectCode: string,
  taskId: string,
  decision: "pass" | "reject",
  reason?: string,
  expectedRevision?: number,
): Promise<LlmImageProject> {
  return mutate(
    projectCode,
    (project) => {
      decideTask(project, taskId, decision, reason);
      // 已发布状态在原项目列表也可根据此快照投影，不提前覆盖项目详情。
      if (decision === "pass") generatePending(project);
    },
    expectedRevision,
  );
}

/** 同配置继续/重试，仅处理未完成项；返修后重新提交本任务一级质检。 */
export async function runLlmPendingTasks(
  projectCode: string,
  taskId?: string,
): Promise<LlmImageProject> {
  const run = () =>
    mutate(projectCode, async (project) => {
      const trial = project.tasks.find((task) => task.isTrial);
      // 手动停止不抹除已通过事实；驳回返修的试标则必须重新审核才能恢复。
      if (
        !trial ||
        (trial.status !== "rework" && trial.completedLevels.includes(1))
      )
        project.gateOpen = true;
      if (project.config.workflow) {
        // 保留历史项目和结果；设计模式暂停续跑，不切换为模拟生成。
        if (!__WORKFLOW_EXECUTION__ || !taskId) throw llmError("unavailable");
        await generateWorkflowPending(project, taskId);
      } else generatePending(project, taskId);
    });
  if (!navigator.locks) return run();
  return navigator.locks.request("llm-project-generation:" + projectCode, run);
}

/** 显式重跑试标创建独立运行版本，冻结旧结果，不把已成功任务当作失败重试。 */
export async function rerunLlmTrial(
  projectCode: string,
  taskId: string,
): Promise<LlmImageProject> {
  return mutate(projectCode, (project) => {
    const task = findLlmTask(project, taskId);
    if (!task.isTrial || task.annotationTaskId !== taskId)
      throw llmError("unavailable");
    updateConfiguration(project, project.config);
    generatePending(project);
  });
}

/** 负责人停止尚未启动的调用，保留已经生成及已经发布的内容。 */
export async function stopLlmPendingTasks(
  projectCode: string,
): Promise<LlmImageProject> {
  return mutate(projectCode, (project) => {
    project.gateOpen = false;
    for (const task of project.tasks)
      if (task.status === "waiting") task.generation = "paused";
  });
}

/** 人工核查是显式操作，只清除核查门禁，不替代任何样本或任务质检。 */
export async function inspectLlmTask(
  projectCode: string,
  taskId: string,
): Promise<LlmImageProject> {
  return mutate(projectCode, (project) => {
    findLlmTask(project, taskId).requiresInspection = false;
  });
}

/** 新提示词/模型/映射版本固定新任务，重新试标；保留此前正式版本。 */
export async function updateLlmProjectConfig(
  projectCode: string,
  config: LlmImageConfig,
): Promise<LlmImageProject> {
  return mutate(projectCode, (project) => {
    if (project.config.workflow) throw llmError("invalidConfig");
    updateConfiguration(project, config);
    generatePending(project);
  });
}

/** 数据集正式结果按稳定datasetId和sampleId匹配，不用文件名猜测来源。 */
export async function getLlmPublishedResults(
  datasetId: number,
  sampleId?: string,
): Promise<LlmPublishedResult[]> {
  const snapshot = await readSnapshot();
  return snapshot.projects
    .filter((p) => p.datasetId === datasetId)
    .flatMap((p) => p.published)
    .filter((r) => sampleId === undefined || r.sampleId === sampleId)
    .sort(
      (a, b) =>
        b.publishedAt.localeCompare(a.publishedAt) || b.version - a.version,
    );
}
