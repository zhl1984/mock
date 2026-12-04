import { readMockStorage } from "@/api/mock-storage";
import { EMBODIED_OPEN_PROJECT_CODE } from "@/api/project-design-seed";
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

const OPEN_DEFAULT_MEDIA_IDS: Record<string, string[]> = {
  "project-task-1": [
    "open-aloha-cups",
    "open-aloha-blank",
    "open-ego4d-retail",
  ],
  "project-task-3": [
    "open-aloha-cups",
    "open-aloha-blank",
    "open-ego4d-retail",
  ],
  "project-task-5": [
    "open-aloha-cups",
    "open-aloha-blank",
    "open-ego4d-retail",
  ],
};

/** 构造开放词表项目样本元数据：前两个为 ALOHA 640×480@50fps 真实三视角，第三个为 Ego4D 单视角。 */
function buildOpenDefaultSample(
  mediaId: string,
  index: number,
): EmbodiedVideoSample {
  if (mediaId === "open-ego4d-retail") {
    return {
      itemId: `project-sample-${index + 1}`,
      mediaId,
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
    };
  }
  return {
    itemId: `project-sample-${index + 1}`,
    mediaId,
    url: "media/embodied-annotation/aloha-multiview/cam_high.mp4",
    durationMs: 8000,
    fps: 50,
    width: 640,
    height: 480,
  };
}

/** 任务绑定素材优先，只有无配置记录时使用对应项目类型的内置视频演示清单；空列表保持为空。 */
export async function getEmbodiedTaskMedia(
  projectId: string,
  taskId: string,
): Promise<EmbodiedVideoSample[]> {
  const stored = await readMockStorage(
    `embodied-task-media:${projectId}:${taskId}`,
    isSamples,
  );
  if (stored) return stored;
  if (projectId === EMBODIED_OPEN_PROJECT_CODE) {
    const mediaIds =
      OPEN_DEFAULT_MEDIA_IDS[taskId] ??
      OPEN_DEFAULT_MEDIA_IDS["project-task-1"]!;
    return mediaIds.map(buildOpenDefaultSample);
  }
  return Array.from({ length: 6 }, (_, index) => ({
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
  }));
}
