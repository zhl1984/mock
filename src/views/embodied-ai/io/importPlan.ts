import type { TaskSnapshot } from "../domain/model";
import type { AnnotationDocument } from "./annotationDocument";

export type ImportConflict =
  | "new-task"
  | "append"
  | "replace-episode"
  | "task-conflict";

/**
 * 冲突只作预览，不改变当前任务或历史，交互确认后才创建新快照。
 * 配置差异按保守策略判为冲突，即使仅选项顺序不同也不静默覆盖。
 * taskId 不同意味着新任务，不得把它的 Episode 加入当前任务。
 */
export function inspectImport(
  document: AnnotationDocument,
  existing?: TaskSnapshot,
): ImportConflict {
  if (!existing || existing.task.id !== document.task.id) return "new-task";
  const { name, description, config } = existing.task;
  if (
    name !== document.task.name ||
    description !== document.task.description ||
    JSON.stringify(config) !== JSON.stringify(document.task.config)
  )
    return "task-conflict";
  return existing.task.episodeIds.includes(document.episode.id)
    ? "replace-episode"
    : "append";
}

/**
 * 替换/独立导入必须显式传入决定；原编辑保护及存储成功由调用方负责。
 * 独立导入只重建任务/Episode 身份，片段身份仍在 Episode 内解释。
 * 返回副本便于在存储事务失败时保留原内存数据，不先清空再写。
 * new-task 初始 revision=0，首次数据库写入期望值为 -1。
 */
export function applyImport(
  document: AnnotationDocument,
  existing: TaskSnapshot | undefined,
  decision: "normal" | "replace" | "independent",
  makeId: () => string = () => crypto.randomUUID(),
): TaskSnapshot {
  const conflict = inspectImport(document, existing);
  const episode = structuredClone(document.episode);
  if (decision === "independent") {
    const taskId = makeId();
    episode.source = episode.source ?? {
      taskId: document.task.id,
      episodeId: document.episode.id,
      schemaVersion: 2,
    };
    episode.id = makeId();
    episode.taskId = taskId;
    return {
      task: {
        ...structuredClone(document.task),
        id: taskId,
        episodeIds: [episode.id],
        revision: 0,
      },
      episodes: [episode],
    };
  }
  if (conflict === "task-conflict")
    throw new Error("Shared task conflicts; import independently or cancel");
  if (conflict === "replace-episode" && decision !== "replace")
    throw new Error("Episode replacement requires confirmation");
  if (conflict === "new-task")
    return {
      task: {
        ...structuredClone(document.task),
        episodeIds: [episode.id],
        revision: 0,
      },
      episodes: [episode],
    };
  const next = structuredClone(existing!);
  const index = next.episodes.findIndex((item) => item.id === episode.id);
  if (index < 0) {
    next.episodes.push(episode);
    next.task.episodeIds.push(episode.id);
  } else next.episodes[index] = episode;
  next.task.revision++;
  return next;
}
