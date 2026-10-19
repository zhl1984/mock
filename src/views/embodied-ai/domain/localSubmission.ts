import { isClipComplete } from "./clips";
import type { TaskSnapshot } from "./model";

/** 当前Episode的本地提交复用完整性规则；不隐式确认草稿、不上传。 */
export async function submitLocalEpisode(
  snapshot: TaskSnapshot,
  episodeId: string,
  save: () => Promise<boolean>,
): Promise<"task" | "clips" | "saveFailed" | "saved"> {
  if (!snapshot.task.name.trim() || !snapshot.task.description.trim())
    return "task";
  const episode = snapshot.episodes.find((item) => item.id === episodeId);
  // 空片段与修改后未重新确认的片段都不能通过提交校验。
  if (
    !episode?.clips.length ||
    episode.clips.some(
      (clip) =>
        !isClipComplete(clip, episode.media.frameTable, snapshot.task.config),
    )
  )
    return "clips";
  // 保存失败由持久化层显示详情，调用方不可提前显示成功。
  return (await save()) ? "saved" : "saveFailed";
}
