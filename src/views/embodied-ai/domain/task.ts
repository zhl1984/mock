import { parseAnnotationConfig } from "../annotationConfig";
import { clipErrors } from "./clips";
import type { TaskSnapshot } from "./model";

/**
 * 先完整校验再复制应用，失败不影响原任务；旧失效值保留待修正。
 * 共享配置变化扫描全部 Episode；有效确认不因无关枚举变化失效。
 * 成功后调用层清理受影响历史，失败则保留原历史和旧配置。
 */
export function replaceTaskConfig(
  snapshot: TaskSnapshot,
  input: unknown,
): TaskSnapshot {
  const config = parseAnnotationConfig(input);
  const next = structuredClone(snapshot);
  next.task.config = config;
  next.task.configRevision++;
  next.task.revision++;
  for (const episode of next.episodes) {
    for (const clip of episode.clips) {
      if (clipErrors(clip, episode.media.frameTable, config).length)
        clip.confirmedRevision = null;
    }
  }
  return next;
}
