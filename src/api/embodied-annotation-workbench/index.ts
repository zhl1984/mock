import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { getCreatedProjectDesignDetail } from "@/api/project-design";
import { EMBODIED_OPEN_PROJECT_CODE } from "@/api/project-design-seed";
import { i18n } from "@/locales";
import { DEFAULT_EMBODIED_MEDIA_ID, getEmbodiedTaskMedia } from "./task-media";
import { buildOpenVocabularyEpisode } from "./seed-open";
import { validateEpisode } from "./validation";
import {
  isEpisodeSnapshot,
  removeUnboundSupplement,
} from "./storage-validation";
import { loadEmbodiedTemplate, normalizeEpisodeTemplate } from "./template";
import { validateEpisodeTemplate } from "./template-values";
import type {
  EmbodiedMode,
  EmbodiedVideoSample,
  EmbodiedEpisode,
  EpisodeSnapshot,
  WorkbenchContext,
} from "./types";

/** 明确的具身任务绑定，供页面异步加载后展示入口和样本导航。 */
export interface EmbodiedTask {
  toolCode: typeof EMBODIED_DESIGNER_CODE;
  embodiedMode: EmbodiedMode;
  mode: "annotation" | "review";
  annotationTaskId: string;
  taskName: string;
  sampleIds: string[];
  samples: EmbodiedVideoSample[];
}

export const EMBODIED_DESIGNER_CODE = "EMBODIED_DESIGNER";
const tasks: Record<string, string> = {
  "project-task-1": "graspAnnotation",
  "project-task-3": "trajectoryAnnotation",
  "project-task-5": "intentAnnotation",
  "project-task-2": "graspReview",
  "project-task-4": "trajectoryReview",
  "project-task-6": "intentReview",
};
const openTasks: Record<string, string> = {
  "project-task-1": "openActionAnnotation",
  "project-task-3": "multiviewObjectAnnotation",
  "project-task-5": "gripperCleaningAnnotation",
  "project-task-2": "openActionReview",
  "project-task-4": "multiviewObjectReview",
  "project-task-6": "gripperCleaningReview",
};
// 审核与对应标注共用素材及答案，不按任务顺序猜测来源。
const reviewTasks: Record<string, string> = {
  "project-task-2": "project-task-1",
  "project-task-4": "project-task-3",
  "project-task-6": "project-task-5",
};

/** 显式绑定具身标注/审核任务，支持传统 SOP 模板与开放词表多视角两类项目。 */
export async function getEmbodiedTask(
  projectId: string,
  taskId: string,
): Promise<EmbodiedTask | null> {
  if (!projectId.startsWith("PJLOCAL")) return null;
  const project = await getCreatedProjectDesignDetail(projectId);
  if (!project) return null;
  const isOpenVocabulary =
    project.embodiedMode === "open-vocabulary" ||
    project.projectCode === EMBODIED_OPEN_PROJECT_CODE;
  if (!isOpenVocabulary && project.projectName !== "测试具身智能") return null;
  const nameKey = isOpenVocabulary ? openTasks[taskId] : tasks[taskId];
  if (!nameKey) return null;
  const annotationTaskId = reviewTasks[taskId] ?? taskId;
  const samples = await getEmbodiedTaskMedia(projectId, annotationTaskId);
  return {
    toolCode: EMBODIED_DESIGNER_CODE,
    embodiedMode: isOpenVocabulary ? "open-vocabulary" : "sop",
    mode: reviewTasks[taskId] ? "review" : "annotation",
    annotationTaskId,
    taskName: i18n.global.t(
      `taskManagement.projectTasks.designNames.${nameKey}`,
    ),
    sampleIds: samples.map((item) => item.itemId),
    samples,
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
function storageKey(
  context: WorkbenchContext,
  mediaId = DEFAULT_EMBODIED_MEDIA_ID,
): string {
  const parts = [
    context.projectId,
    reviewTasks[context.taskId] ?? context.taskId,
    context.itemId,
  ];
  if (mediaId !== DEFAULT_EMBODIED_MEDIA_ID) parts.push(mediaId);
  return `embodied-annotation:${parts.map(encodeURIComponent).join(":")}`;
}

/** 任务详情按当前素材读取提交状态，不依赖工作台模板是否已配置完成。 */
export async function getEmbodiedSampleSubmitted(
  context: WorkbenchContext,
): Promise<boolean> {
  const task = await getContextTask(context);
  const sample = task.samples.find((item) => item.itemId === context.itemId)!;
  const saved = await readMockStorage(
    storageKey(context, sample.mediaId),
    isEpisodeSnapshot,
  );
  return saved?.episode.qualityState === "质检中";
}

/**
 * 按项目、任务和样本读取完整快照，无保存记录时从空白开始标注。
 * 使用当前绑定模板规范化加载副本；损坏文件或缺失模板直接反馈。
 * 加载不保存，不改写用户已试标的源文件及原保存时间。
 */
export async function loadEmbodiedEpisode(
  context: WorkbenchContext,
): Promise<EpisodeSnapshot> {
  const task = await getContextTask(context);
  const sample = task.samples.find((item) => item.itemId === context.itemId)!;
  const key = storageKey(context, sample.mediaId);
  const saved = await readMockStorage(key, isEpisodeSnapshot);
  const template = await loadEmbodiedTemplate(context);
  if (saved) {
    const cleaned = removeUnboundSupplement(saved);
    // 历史补充字段按用户要求移除；不重置savedAt或覆盖其他标注。
    const normalized = normalizeEpisodeTemplate(cleaned, template);
    // 首次迁移动作绑定ID需落盘，后续模板重命名不会再次依赖旧显示名。
    const migratedBinding =
      template.editorKind === "embodied" &&
      saved.episode.actions.some(
        (item, index) =>
          !item.labelId && normalized.episode.actions[index]?.labelId,
      );
    if (JSON.stringify(cleaned) !== JSON.stringify(saved) || migratedBinding)
      await writeMockStorage(key, migratedBinding ? normalized : cleaned);
    normalized.episode.durationMs = sample.durationMs;
    normalized.episode.fps = sample.fps;
    normalized.episode.resolution = `${sample.width}×${sample.height}`;
    normalized.episode.video = {
      mediaId: sample.mediaId,
      url: sample.url,
      width: sample.width,
      height: sample.height,
      thumbnailAtlas: sample.thumbnailAtlas,
    };
    // 开放模式样本补充同步多视角相机与机械臂夹爪通道定义，避免旧暂存缺失媒体配置。
    if (task.embodiedMode === "open-vocabulary") {
      const openSeed = buildOpenVocabularyEpisode(
        task.taskName,
        sample,
        Math.max(0, task.sampleIds.indexOf(context.itemId)),
      );
      normalized.episode.embodiedMode = "open-vocabulary";
      if (!normalized.episode.cameras?.length && openSeed.cameras?.length)
        normalized.episode.cameras = openSeed.cameras;
      if (
        !normalized.episode.gripperSeries?.length &&
        openSeed.gripperSeries?.length
      )
        normalized.episode.gripperSeries = openSeed.gripperSeries;
      if (!normalized.episode.objectLexicon?.length && openSeed.objectLexicon)
        normalized.episode.objectLexicon = openSeed.objectLexicon;
    }
    return normalized;
  }
  const sampleIndex = Math.max(0, task.sampleIds.indexOf(context.itemId));
  if (task.embodiedMode === "open-vocabulary") {
    return normalizeEpisodeTemplate(
      {
        episode: buildOpenVocabularyEpisode(task.taskName, sample, sampleIndex),
        savedAt: null,
      },
      template,
    );
  }
  // 从业务元数据构造空白快照，不把已标演示种子带入生产加载链路。
  const episode: EmbodiedEpisode = {
    id: `EP-20260908-${String(task.sampleIds.indexOf(context.itemId) + 21).padStart(6, "0")}`,
    taskName: task.taskName,
    taskDescription: "",
    scene: "具身智能",
    source: "第一视角 RGB 视频",
    durationMs: sample.durationMs,
    fps: sample.fps,
    resolution: `${sample.width}×${sample.height}`,
    annotator: "",
    version: "v1.3.0",
    actions: [],
    targets: [],
    media: [{ key: "rgb", label: "RGB 相机", type: "video" }],
    saveState: "本地离线编辑",
    qualityState: "未提交",
    taskNote: "",
    globalAttributes: {},
  };
  episode.video = {
    mediaId: sample.mediaId,
    url: sample.url,
    width: sample.width,
    height: sample.height,
    thumbnailAtlas: sample.thumbnailAtlas,
  };
  return normalizeEpisodeTemplate({ episode, savedAt: null }, template);
}

/** 保存完整样本快照，拒绝覆盖已提交结果；存储成功才返回新的保存时间。 */
export async function saveEmbodiedEpisode(
  context: WorkbenchContext,
  snapshot: EpisodeSnapshot,
): Promise<EpisodeSnapshot> {
  const task = await getContextTask(context);
  const sample = task.samples.find((item) => item.itemId === context.itemId)!;
  const key = storageKey(context, sample.mediaId);
  // 本轮审核仅演示交互，不能通过标注保存入口覆写原始结果。
  if (task.mode === "review")
    throw new Error(i18n.global.t("embodiedWorkbench.locked"));
  const existing = await readMockStorage(key, isEpisodeSnapshot);
  if (existing?.episode.qualityState === "质检中")
    throw new Error(i18n.global.t("embodiedWorkbench.locked"));
  if (!isEpisodeSnapshot(snapshot))
    throw new Error(i18n.global.t("embodiedWorkbench.invalidData"));
  const saved = removeUnboundSupplement(snapshot);
  if (
    snapshot.episode.video &&
    snapshot.episode.video.mediaId !== sample.mediaId
  )
    throw new Error(i18n.global.t("embodiedWorkbench.invalidContext"));
  saved.episode.video = {
    mediaId: sample.mediaId,
    url: sample.url,
    width: sample.width,
    height: sample.height,
    thumbnailAtlas: sample.thumbnailAtlas,
  };
  saved.episode.durationMs = sample.durationMs;
  saved.episode.fps = sample.fps;
  saved.episode.resolution = `${sample.width}×${sample.height}`;
  saved.savedAt = new Date().toISOString();
  await writeMockStorage(key, saved);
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
  const submitted = normalizeEpisodeTemplate(snapshot, template);
  submitted.episode.qualityState = "质检中";
  return saveEmbodiedEpisode(context, submitted);
}
