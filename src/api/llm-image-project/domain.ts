import type {
  JsonValue,
  LlmImageConfig,
  LlmImageProject,
  LlmImageTask,
  LlmSampleResult,
} from "./types";
import { previewLlmResult, writeJsonPath } from "./mapping";
import { llmError, llmText } from "./messages";
import { resolveImageWorkbench } from "./workbench-binding";

/** 记录业务事实时间，模型生成与人工审核共用可追溯事件列表。 */
function event(project: LlmImageProject, message: string): void {
  project.events.push({ at: new Date().toISOString(), message });
}

/** 业务校验使用实际有效样本，不按声明样本数生成不存在的成员。 */
function validateConfig(config: LlmImageConfig): void {
  if (
    !config.prompt.trim() ||
    !config.modelId ||
    !Number.isInteger(config.trialCount) ||
    config.trialCount < 1 ||
    !Number.isInteger(config.levelCount) ||
    config.levelCount < 1 ||
    config.levelCount > 3 ||
    config.reviewPercent <= 0 ||
    config.reviewPercent > 100 ||
    config.frameInterval <= 0
  )
    throw llmError("invalidConfig");
  if (!config.samples.length) throw llmError("emptySamples");
  for (const sample of config.samples) {
    if (
      !sample.id ||
      !sample.imageUrl ||
      !(sample.imageWidth > 0 && sample.imageHeight > 0)
    )
      throw llmError("invalidConfig");
  }
}

/** 生成独立标注和各级质检编号；成员在创建时固定且不跨任务重复。 */
function makeTask(
  samples: LlmImageConfig["samples"],
  index: number,
  trial: boolean,
  levelCount: number,
  version: number,
): LlmImageTask {
  const suffix = version + "-" + (index + 1);
  return {
    id: "llm-task-" + suffix,
    annotationTaskId: "llm-annotation-" + suffix,
    reviewTaskIds: Array.from(
      { length: levelCount },
      (_, level) => "llm-review-" + suffix + "-" + (level + 1),
    ),
    name: trial ? llmText("trial") : llmText("annotation") + " " + (index + 1),
    isTrial: trial,
    samples: samples.map((sample) => ({
      ...structuredClone(sample),
      status: "waiting",
    })),
    generation: "waiting",
    status: "waiting",
    reviewLevel: 1,
    completedLevels: [],
    reviewedSampleIds: [],
    rejectedSampleIds: [],
    requiresInspection: false,
  };
}

/** 按稳定范围前N个唯一样本生成试标；剩余素材按原每批数量拆分。 */
export function createProjectExecution(
  projectCode: string,
  projectName: string,
  datasetId: number,
  config: LlmImageConfig,
  batchSize: number,
  version = 1,
): LlmImageProject {
  validateConfig(config);
  if (!Number.isSafeInteger(batchSize) || batchSize < 1)
    throw llmError("invalidConfig");
  // 同一身份重复出现时保留第一次，避免后续重复记录替换冻结的素材引用。
  const unique = config.samples.filter(
    (sample, index, samples) =>
      samples.findIndex((item) => item.id === sample.id) === index,
  );
  const tasks: LlmImageTask[] = [];
  let offset = 0;
  if (config.trialEnabled) {
    offset = Math.min(config.trialCount, unique.length);
    tasks.push(
      makeTask(
        unique.slice(0, offset),
        tasks.length,
        true,
        config.levelCount,
        version,
      ),
    );
  }
  for (; offset < unique.length; offset += batchSize)
    tasks.push(
      makeTask(
        unique.slice(offset, offset + batchSize),
        tasks.length,
        false,
        config.levelCount,
        version,
      ),
    );
  return {
    projectCode,
    projectName,
    datasetId,
    config: structuredClone({ ...config, samples: unique }),
    configVersion: version,
    batchSize,
    revision: 0,
    tasks,
    gateOpen: !config.trialEnabled,
    published: [],
    events: [],
  };
}

/** 从任一任务路由编号查找同一成员快照，错误编号不回填其他任务。 */
export function findLlmTask(
  project: LlmImageProject,
  taskId: string,
): LlmImageTask {
  const task = project.tasks.find(
    (item) =>
      item.id === taskId ||
      item.annotationTaskId === taskId ||
      item.reviewTaskIds.includes(taskId),
  );
  if (!task) throw llmError("unavailable");
  return task;
}

/** 校验质检入口与当前层级一致，禁止旧URL绕过待开始/已完成层级。 */
function activeReview(
  project: LlmImageProject,
  reviewId: string,
): LlmImageTask {
  const task = findLlmTask(project, reviewId);
  if (
    task.status !== "review" ||
    task.reviewTaskIds[task.reviewLevel - 1] !== reviewId
  )
    throw llmError("staleReview");
  return task;
}

/** 试标一级全审；其他级遵循配置抽检比例，以稳定样本顺序明确应审范围。 */
export function requiredReviewSamples(
  project: LlmImageProject,
  task: LlmImageTask,
): string[] {
  const count =
    task.isTrial && task.reviewLevel === 1
      ? task.samples.length
      : Math.max(
          1,
          Math.ceil(
            (task.samples.length *
              (project.config.reviewPercents?.[task.reviewLevel - 1] ??
                project.config.reviewPercent)) /
              100,
          ),
        );
  return task.samples.slice(0, count).map((sample) => sample.id);
}

/** 设计mock按显式映射写出JSON；不是一次真实模型推理的预测结论。 */
function mockOutput(
  project: LlmImageProject,
  task: LlmImageTask,
  sampleIndex: number,
): JsonValue {
  const mapping = project.config.mapping,
    sample = task.samples[sampleIndex]!;
  const normalized = mapping.coordinateSpace === "normalized";
  const sx = normalized ? 1 : sample.imageWidth,
    sy = normalized ? 1 : sample.imageHeight;
  let target: JsonValue = {};
  const label = Object.keys(project.config.templateMappings)[0] ?? "car";
  const coordinates: JsonValue =
    mapping.geometry === "rectangle"
      ? [
          0.2 * sx,
          0.3 * sy,
          (mapping.coordinateFormat === "xywh" ? 0.25 : 0.45) * sx,
          (mapping.coordinateFormat === "xywh" ? 0.3 : 0.6) * sy,
        ]
      : mapping.geometry === "point"
        ? [0.35 * sx, 0.45 * sy]
        : [
            [0.2 * sx, 0.3 * sy],
            [0.45 * sx, 0.3 * sy],
            [0.45 * sx, 0.6 * sy],
            [0.2 * sx, 0.6 * sy],
          ];
  target = writeJsonPath(target, mapping.labelPath, label);
  target = writeJsonPath(target, mapping.geometryPath, coordinates);
  if (mapping.attributesPath)
    target = writeJsonPath(target, mapping.attributesPath, 0.9);
  let output: JsonValue = {};
  if (mapping.objectsPath)
    output = writeJsonPath(output, mapping.objectsPath, [target]);
  if (mapping.tagsPath)
    output = writeJsonPath(output, mapping.tagsPath, {
      roadType: "普通道路",
      roadShape: "直路",
      weather: "不确定",
      lighting: "白天柔光",
      visibility: "良好",
      surface: "干燥",
      trafficDensity: "稀疏",
      laneMarkings: "不确定",
      trafficLights: "不确定",
      pedestrians: "是",
      cyclists: "是",
      obstacles: "否",
      construction: "否",
      riskLevel: "中",
      riskFactors: "行人与电动两轮车交织通行",
      uncertainty: "天空未进入画面，远处标志和被遮挡区域细节无法确认",
      drivableArea: "道路中部可通行路面，近景为铺装人行区域",
      sceneDescription:
        "城市道路监控画面，道路两侧可见沿街建筑、路侧设施及交通参与者",
    });
  if (mapping.captionPath)
    output = writeJsonPath(output, mapping.captionPath, llmText("mockCaption"));
  return output;
}

/** 同一套待执行条件用于历史项目和已发布工作流。 */
export function pendingGenerationTasks(
  project: LlmImageProject,
  onlyTaskId?: string,
) {
  return project.tasks.filter((task) => {
    // 自动放行只处理待执行任务；返修必须由明确的重新提交动作推进。
    if (task.status === "rework" && !onlyTaskId) return false;
    if (
      onlyTaskId &&
      task.id !== onlyTaskId &&
      task.annotationTaskId !== onlyTaskId
    )
      return false;
    return !(
      (!task.isTrial && !project.gateOpen) ||
      task.status === "published" ||
      task.requiresInspection ||
      (task.status === "review" && task.generation === "ready")
    );
  });
}

/** 全部样本就绪后进入一级审核，失败保留已生成结果。 */
export function finishGeneration(task: LlmImageTask) {
  if (task.samples.some((sample) => sample.status !== "generated")) {
    task.generation = "failed";
    if (task.status !== "rework") task.status = "waiting";
    return;
  }
  task.generation = "ready";
  task.status = "review";
  task.reviewLevel = 1;
  task.reviewedSampleIds = [];
  task.rejectedSampleIds = [];
  task.completedLevels = [];
}

/** 历史项目沿用模拟执行，方案项目只能从真实任务入口生成。 */
export function generatePending(
  project: LlmImageProject,
  onlyTaskId?: string,
): void {
  if (project.config.workflow) return;
  for (const task of pendingGenerationTasks(project, onlyTaskId)) {
    task.generation = "running";
    for (let index = 0; index < task.samples.length; index += 1) {
      const sample = task.samples[index]!;
      // 已成功结果及人工修订保持，不重复模拟生成。
      if (sample.status === "generated" && sample.result) continue;
      try {
        const output = mockOutput(project, task, index);
        const mapped = previewLlmResult(
          output,
          project.config.mapping,
          sample.imageWidth,
          sample.imageHeight,
          project.config.templateMappings,
        );
        sample.result = {
          raw: structuredClone(output),
          current: structuredClone(output),
          ...mapped,
          history: [],
        };
        sample.status = "generated";
        delete sample.error;
      } catch (error: unknown) {
        sample.status = "failed";
        sample.error =
          error instanceof Error ? error.message : llmText("failed");
      }
    }
    finishGeneration(task);
  }
}

/** 审核可直接修订；模型原始快照不变，并使该样本旧审核确认失效。 */
export function reviseSample(
  project: LlmImageProject,
  taskId: string,
  sampleId: string,
  current: JsonValue,
  actor: string,
): void {
  const task = findLlmTask(project, taskId);
  const review = task.reviewTaskIds.includes(taskId);
  if (review) {
    activeReview(project, taskId);
    // Review-only tasks can record a decision but cannot replace a result.
    if (resolveImageWorkbench(project.config, true).mode === "review-only")
      throw llmError("notEditable");
  } else if (task.status !== "rework") throw llmError("notEditable");
  const sample = task.samples.find((item) => item.id === sampleId);
  if (!sample?.result) throw llmError("notReady");
  const mapped = previewLlmResult(
    current,
    project.config.mapping,
    sample.imageWidth,
    sample.imageHeight,
    project.config.templateMappings,
  );
  const before = structuredClone(sample.result.current);
  sample.result = {
    raw: sample.result.raw,
    current: structuredClone(current),
    ...mapped,
    history: [
      ...sample.result.history,
      {
        at: new Date().toISOString(),
        actor,
        before,
        after: structuredClone(current),
      },
    ],
  };
  sample.status = "generated";
  task.reviewedSampleIds = task.reviewedSampleIds.filter(
    (id) => id !== sampleId,
  );
  task.rejectedSampleIds = task.rejectedSampleIds.filter(
    (id) => id !== sampleId,
  );
}

/** 当前级样本结论独立保存，不能把一张图片通过当作整个任务通过。 */
export function markSampleReviewed(
  project: LlmImageProject,
  reviewId: string,
  sampleId: string,
  decision: "pass" | "reject",
  reason?: string,
): void {
  const task = activeReview(project, reviewId);
  const sample = task.samples.find((item) => item.id === sampleId);
  if (!sample?.result || sample.status !== "generated")
    throw llmError("notReady");
  if (decision === "reject" && !reason?.trim())
    throw llmError("reasonRequired");
  task.reviewedSampleIds = task.reviewedSampleIds.filter(
    (id) => id !== sampleId,
  );
  task.rejectedSampleIds = task.rejectedSampleIds.filter(
    (id) => id !== sampleId,
  );
  if (decision === "pass") task.reviewedSampleIds.push(sampleId);
  else {
    task.rejectedSampleIds.push(sampleId);
    task.rejectionReason = reason;
  }
}

/** 任务通过须应审范围全部完成；一级试标放行与最终发布是两个独立事实。 */
export function decideTask(
  project: LlmImageProject,
  reviewId: string,
  decision: "pass" | "reject",
  reason?: string,
): void {
  const task = activeReview(project, reviewId);
  if (decision === "reject") {
    if (!reason?.trim()) throw llmError("reasonRequired");
    task.status = "rework";
    task.rejectionReason = reason;
    task.completedLevels = [];
    task.reviewedSampleIds = [];
    task.reviewLevel = 1;
    if (task.isTrial) {
      project.gateOpen = false;
      for (const other of project.tasks.filter((item) => !item.isTrial)) {
        if (other.status === "waiting") other.generation = "paused";
        else if (other.status !== "published") other.requiresInspection = true;
      }
    }
    event(project, task.name + ": " + reason);
    return;
  }
  if (task.requiresInspection) throw llmError("inspectRequired");
  if (
    task.rejectedSampleIds.length ||
    requiredReviewSamples(project, task).some(
      (id) => !task.reviewedSampleIds.includes(id),
    )
  )
    throw llmError("reviewIncomplete");
  task.completedLevels.push(task.reviewLevel);
  if (task.isTrial && task.reviewLevel === 1) project.gateOpen = true;
  if (task.reviewLevel < project.config.levelCount) {
    task.reviewLevel += 1;
    task.reviewedSampleIds = [];
    task.rejectedSampleIds = [];
  } else {
    task.status = "published";
    for (const sample of task.samples) {
      if (!sample.result) throw llmError("notReady");
      project.published.push({
        id: project.projectCode + ":" + project.configVersion + ":" + sample.id,
        projectCode: project.projectCode,
        projectName: project.projectName,
        datasetId: project.datasetId,
        sampleId: sample.id,
        version: project.configVersion,
        publishedAt: new Date().toISOString(),
        sample: {
          id: sample.id,
          name: sample.name,
          imageUrl: sample.imageUrl,
          imageWidth: sample.imageWidth,
          imageHeight: sample.imageHeight,
          sourceVideo: sample.sourceVideo,
          timestamp: sample.timestamp,
        },
        result: structuredClone(sample.result),
      });
    }
  }
  event(
    project,
    task.name +
      ": " +
      llmText("reviewLevel", { level: task.completedLevels.at(-1) ?? 1 }),
  );
}

/** 变更生成配置重建试标和普通任务；已发布历史保持固定，配置不混批。 */
export function updateConfiguration(
  project: LlmImageProject,
  config: LlmImageConfig,
): void {
  const batchSize =
    project.batchSize ??
    project.tasks.find((task) => !task.isTrial)?.samples.length ??
    Math.max(1, config.samples.length);
  const next = createProjectExecution(
    project.projectCode,
    project.projectName,
    project.datasetId,
    { ...config, trialEnabled: true },
    batchSize,
    project.configVersion + 1,
  );
  project.archivedRuns = [
    ...(project.archivedRuns ?? []),
    {
      configVersion: project.configVersion,
      config: structuredClone(project.config),
      tasks: structuredClone(project.tasks),
    },
  ];
  project.config = next.config;
  project.configVersion = next.configVersion;
  project.tasks = next.tasks;
  project.gateOpen = false;
  event(project, llmText("configure"));
}

/** 未使用的结果类型在领域层明确引用，避免UI另造不兼容的结果契约。 */
export type { LlmSampleResult };
