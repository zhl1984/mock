import type {
  Dataset,
  DatasetSample,
  DatasetSampleListResult,
} from "./dataset";
import { i18n } from "@/locales";
import frameManifest from "../../mock/data/embodied-video-frames.json";
import { VIDEO_DATASET_TYPE } from "./dataset-type-codes";
import { compareAndSwapMockStorage, readMockStorage } from "./mock-storage";

export const EMBODIED_VIDEO_DATASET_ID = 920021;
export const EMBODIED_VIDEO_FRAME_COUNT = frameManifest.length;
export const FRAME_VECTOR_MOCK_DURATION = 1800;
const datasetId = EMBODIED_VIDEO_DATASET_ID;
const videoId = 9200210;
const videoName = "ego-retail-item-grasping.mp4";
const settingsKey = "embodied-video-dataset-settings";
const createdAt = "2026-12-01T05:38:00.000Z";

interface DemoSettings {
  sceneIds?: number[];
  vectorStartedAt?: number;
  updatedAt?: string;
}

/** 读取示例专用的场景和向量任务，不访问真实数据集接口。 */
export function getEmbodiedVideoSettings(): Promise<DemoSettings | null> {
  return readMockStorage(settingsKey, (value): value is DemoSettings => {
    if (!value || typeof value !== "object" || Array.isArray(value))
      return false;
    const settings = value as Partial<DemoSettings>;
    return (
      (settings.sceneIds === undefined ||
        (Array.isArray(settings.sceneIds) &&
          settings.sceneIds.every(
            (id) => Number.isSafeInteger(id) && id > 0,
          ))) &&
      (settings.vectorStartedAt === undefined ||
        Number.isFinite(settings.vectorStartedAt)) &&
      (settings.updatedAt === undefined ||
        typeof settings.updatedAt === "string")
    );
  });
}

/** 合并单项变更，避免场景保存覆盖向量任务，反之亦然。 */
export async function saveEmbodiedVideoSettings(patch: DemoSettings) {
  const previous = await getEmbodiedVideoSettings();
  const next = { ...previous, ...patch, updatedAt: new Date().toISOString() };
  if (!(await compareAndSwapMockStorage(settingsKey, previous, next)))
    throw new Error(i18n.global.t("datasetManagement.copy.changed"));
  return next;
}

/** 素材随应用打包，使用同源静态地址，避免被图库解析到业务 API。 */
function mediaUrl(name: string): string {
  return new URL(
    `${import.meta.env.BASE_URL}media/embodied-annotation/${name}`,
    window.location.origin,
  ).href;
}

/** 抽帧示例独立于原视频帧项目和真实数据集。 */
export function getEmbodiedVideoDataset(): Dataset {
  return {
    id: datasetId,
    name: i18n.global.t("datasetManagement.detail.frameDemoDataset"),
    dataType: VIDEO_DATASET_TYPE,
    dataFormat: "MP4",
    status: "SUCCESS",
    itemCount: 1,
    projectReferenceCount: 0,
    description: i18n.global.t(
      "datasetManagement.detail.frameDemoDescription",
      { count: EMBODIED_VIDEO_FRAME_COUNT },
    ),
    isDeleted: false,
    createdAt,
    updatedAt: createdAt,
  };
}

/** 目录卡片对应一个视频样本，抽帧不计作独立数据集成员。 */
export function getEmbodiedVideoSamples(
  id: number,
  page: number,
  pageSize: number,
): DatasetSampleListResult | undefined {
  if (id !== datasetId) return;
  return {
    list:
      page === 1
        ? [
            {
              id: videoId,
              name: videoName,
              imagePath: mediaUrl("retail-dataset-frames/frame-001.jpg"),
              videoUrl: mediaUrl(videoName),
              frameCount: frameManifest.length,
            },
          ]
        : [],
    total: 1,
    page,
    pageSize,
  };
}

/** 按数据集和原视频的身份读取已抽帧数据；无匹配时不借用其他视频的帧。 */
export function getVideoFramePage(
  id: number,
  sampleId: number,
  page: number,
  pageSize: number,
): DatasetSampleListResult | undefined {
  if (id !== datasetId || sampleId !== videoId) return;
  const start = (page - 1) * pageSize;
  const list: DatasetSample[] = frameManifest
    .slice(start, start + pageSize)
    .map((frame, index) => ({
      ...frame,
      id: 920021001 + start + index,
      filePath: `retail-dataset-frames/${frame.name}`,
      imagePath: mediaUrl(`retail-dataset-frames/${frame.name}`),
      sourceVideo: videoName,
    }));
  return { list, total: frameManifest.length, page, pageSize };
}
