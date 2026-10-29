import { readMockStorage } from "@/api/mock-storage";
import type { EmbodiedVideo, EmbodiedVideoSample } from "./types";

export const DEFAULT_EMBODIED_MEDIA_ID = "ego-retail-item-grasping";

/** 素材有可用地址和准确元数据后才建立时间轴，不能从其他视频猜测帧率。 */
export function isEmbodiedVideo(value: unknown): value is EmbodiedVideo {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (
    typeof item.mediaId !== "string" ||
    !item.mediaId.trim() ||
    typeof item.url !== "string" ||
    !item.url.trim() ||
    typeof item.width !== "number" ||
    !Number.isFinite(item.width) ||
    item.width <= 0 ||
    typeof item.height !== "number" ||
    !Number.isFinite(item.height) ||
    item.height <= 0
  )
    return false;
  if (item.thumbnailAtlas === undefined) return true;
  if (!item.thumbnailAtlas || typeof item.thumbnailAtlas !== "object")
    return false;
  const atlas = item.thumbnailAtlas as Record<string, unknown>;
  return (
    typeof atlas.url === "string" &&
    !!atlas.url.trim() &&
    [atlas.columns, atlas.rows, atlas.frameCount].every(
      (count) =>
        typeof count === "number" && Number.isSafeInteger(count) && count > 0,
    ) &&
    Number(atlas.frameCount) <= Number(atlas.columns) * Number(atlas.rows)
  );
}

/** 校验任务样本集合，拒绝重复样本ID和不可计算的时间参数。 */
function isSamples(value: unknown): value is EmbodiedVideoSample[] {
  return (
    Array.isArray(value) &&
    value.every((item: unknown) => {
      if (!isEmbodiedVideo(item)) return false;
      const sample = item as Partial<EmbodiedVideoSample>;
      return (
        typeof sample.itemId === "string" &&
        !!sample.itemId.trim() &&
        typeof sample.durationMs === "number" &&
        Number.isFinite(sample.durationMs) &&
        sample.durationMs > 0 &&
        typeof sample.fps === "number" &&
        Number.isFinite(sample.fps) &&
        sample.fps > 0
      );
    }) &&
    new Set(value.map((item: EmbodiedVideoSample) => item.itemId)).size ===
      value.length
  );
}

/** 任务绑定素材优先，只有无配置记录时使用原视频演示清单；空列表保持为空。 */
export async function getEmbodiedTaskMedia(
  projectId: string,
  taskId: string,
): Promise<EmbodiedVideoSample[]> {
  const stored = await readMockStorage(
    `embodied-task-media:${projectId}:${taskId}`,
    isSamples,
  );
  return (
    stored ??
    Array.from({ length: 6 }, (_, index) => ({
      itemId: `project-sample-${index + 1}`,
      mediaId: DEFAULT_EMBODIED_MEDIA_ID,
      url: "media/embodied-annotation/ego-retail-item-grasping.mp4",
      durationMs: 8986,
      fps: 30,
      width: 1920,
      height: 1080,
      thumbnailAtlas: {
        url: "media/embodied-annotation/ego-retail-frames.jpg",
        columns: 10,
        rows: 27,
        frameCount: 269,
      },
    }))
  );
}
