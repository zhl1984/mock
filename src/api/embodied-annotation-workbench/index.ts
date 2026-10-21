import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { getCreatedProjectDesignDetail } from "@/api/project-design";
import { i18n } from "@/locales";
import { embodiedEpisodeMock } from "./seed";
import { validateEpisode } from "./validation";
import { isEpisodeSnapshot } from "./storage-validation";
import { loadEmbodiedTemplate, normalizeEpisodeTemplate } from "./template";
import { validateEpisodeTemplate } from "./template-values";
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

/**
 * 按项目、任务和样本读取完整快照，首次访问才返回独立种子。
 * 使用当前绑定模板规范化加载副本；损坏文件或缺失模板直接反馈。
 * 加载不保存，不改写用户已试标的源文件及原保存时间。
 */
export async function loadEmbodiedEpisode(
  context: WorkbenchContext,
): Promise<EpisodeSnapshot> {
  const task = await getContextTask(context);
  const saved = await readMockStorage(storageKey(context), isEpisodeSnapshot);
  const template = await loadEmbodiedTemplate(context);
  if (saved) return normalizeEpisodeTemplate(saved, template);
  const episode = structuredClone(embodiedEpisodeMock);
  episode.taskName = task.taskName;
  episode.id = `EP-20260908-${String(task.sampleIds.indexOf(context.itemId) + 21).padStart(6, "0")}`;
  return normalizeEpisodeTemplate({ episode, savedAt: null }, template);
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

/**
 * 旧提交入口同样检查当前模板，避免绕过页面校验提交无效属性。
 * 常规业务校验与模板校验都通过后，复用原保存入口持久化质检状态。
 * 保存失败直接抛错，调用者仍持有原草稿，不提前显示提交成功。
 */
export async function submitEmbodiedEpisode(
  context: WorkbenchContext,
  snapshot: EpisodeSnapshot,
): Promise<EpisodeSnapshot> {
  if (!isEpisodeSnapshot(snapshot))
    throw new Error(i18n.global.t("embodiedWorkbench.invalidData"));
  const template = await loadEmbodiedTemplate(context);
  if (
    [
      ...validateEpisode(snapshot.episode),
      ...validateEpisodeTemplate(snapshot.episode, template),
    ].some((issue) => issue.level === "error")
  )
    throw new Error(i18n.global.t("embodiedWorkbench.submitBlocked"));
  const submitted = structuredClone(snapshot);
  submitted.episode.qualityState = "质检中";
  return saveEmbodiedEpisode(context, submitted);
}
