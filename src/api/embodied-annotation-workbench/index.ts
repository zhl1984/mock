import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { getCreatedProjectDesignDetail } from "@/api/project-design";
import { i18n } from "@/locales";
import { embodiedEpisodeMock } from "./seed";
import { validateEpisode } from "./validation";
import { isEpisodeSnapshot } from "./storage-validation";
import type { EpisodeSnapshot, WorkbenchContext } from "./types";

/** 明确的具身任务绑定，供页面异步加载后展示入口和样本导航。 */
export interface EmbodiedTask {
  toolCode: typeof EMBODIED_DESIGNER_CODE;
  taskName: string;
  sampleIds: string[];
}

export const EMBODIED_DESIGNER_CODE = "EMBODIED_DESIGNER";
const tasks: Record<string, string> = {
  "project-task-1": "graspAnnotation",
  "project-task-3": "trajectoryAnnotation",
  "project-task-5": "intentAnnotation",
};

/** 显式绑定已配置的本地具身项目及三个标注任务，不推断真实接口工具类型。 */
export async function getEmbodiedTask(
  projectId: string,
  taskId: string,
): Promise<EmbodiedTask | null> {
  const nameKey = tasks[taskId];
  if (
    !nameKey ||
    !projectId.startsWith("PJLOCAL") ||
    (await getCreatedProjectDesignDetail(projectId))?.projectName !==
      "测试具身智能"
  )
    return null;
  return {
    toolCode: EMBODIED_DESIGNER_CODE,
    taskName: i18n.global.t(
      `taskManagement.projectTasks.designNames.${nameKey}`,
    ),
    sampleIds: Array.from(
      { length: 6 },
      (_, index) => `project-sample-${index + 1}`,
    ),
  };
}

/** 确保 URL 所指任务及样本存在；拒绝为任意 ID 生成无所属的设计数据。 */
async function getContextTask(context: WorkbenchContext) {
  const task = await getEmbodiedTask(context.projectId, context.taskId);
  if (!task || !task.sampleIds.includes(context.itemId))
    throw new Error(i18n.global.t("embodiedWorkbench.invalidContext"));
  return task;
}

/** 使用编码后的独立 ID 组成键，避免不同项目或样本相互覆盖。 */
function storageKey(context: WorkbenchContext): string {
  return `embodied-annotation:${[context.projectId, context.taskId, context.itemId].map(encodeURIComponent).join(":")}`;
}

/** 读取经完整嵌套校验的快照；首次访问返回独立种子，损坏文件直接反馈。 */
export async function loadEmbodiedEpisode(
  context: WorkbenchContext,
): Promise<EpisodeSnapshot> {
  const task = await getContextTask(context);
  const saved = await readMockStorage(storageKey(context), isEpisodeSnapshot);
  if (saved) return saved;
  const episode = structuredClone(embodiedEpisodeMock);
  episode.taskName = task.taskName;
  episode.id = `EP-20260908-${String(task.sampleIds.indexOf(context.itemId) + 21).padStart(6, "0")}`;
  return { episode, savedAt: null };
}

/** 保存完整样本快照，拒绝覆盖已提交结果；存储成功才返回新的保存时间。 */
export async function saveEmbodiedEpisode(
  context: WorkbenchContext,
  snapshot: EpisodeSnapshot,
): Promise<EpisodeSnapshot> {
  await getContextTask(context);
  const existing = await readMockStorage(
    storageKey(context),
    isEpisodeSnapshot,
  );
  if (existing?.episode.qualityState === "质检中")
    throw new Error(i18n.global.t("embodiedWorkbench.locked"));
  if (!isEpisodeSnapshot(snapshot))
    throw new Error(i18n.global.t("embodiedWorkbench.invalidData"));
  const saved = structuredClone(snapshot);
  saved.savedAt = new Date().toISOString();
  await writeMockStorage(storageKey(context), saved);
  return saved;
}

/** 模拟提交前执行业务校验，通过后原子保存质检状态以便重新进入仍锁定。 */
export async function submitEmbodiedEpisode(
  context: WorkbenchContext,
  snapshot: EpisodeSnapshot,
): Promise<EpisodeSnapshot> {
  if (
    validateEpisode(snapshot.episode).some((issue) => issue.level === "error")
  )
    throw new Error(i18n.global.t("embodiedWorkbench.submitBlocked"));
  const submitted = structuredClone(snapshot);
  submitted.episode.qualityState = "质检中";
  return saveEmbodiedEpisode(context, submitted);
}
