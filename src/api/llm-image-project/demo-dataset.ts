import { IMAGE_ANNOTATION_SAMPLES } from "@/api/image-annotation-samples";
import type { Dataset, DatasetSampleListResult } from "@/api/dataset";
import { llmText } from "./messages";

export const LLM_DEMO_DATASET_ID = 920011;
export const LLM_VIDEO_DEMO_DATASET_ID = 920012;
/** 内置素材拥有独立数据集身份；不冒充用户选择的真实数据集内容。 */
export function getLlmDesignDataset(): Dataset {
  return {
    id: LLM_DEMO_DATASET_ID,
    sceneIds: [11], // 本地场景列表的「治安防控」。
    name: llmText("demoDataset"),
    dataType: "IMAGE",
    status: "SUCCESS",
    itemCount: IMAGE_ANNOTATION_SAMPLES.length,
    projectReferenceCount: 0,
    description: llmText("demoDatasetDescription"),
    isDeleted: false,
    createdAt: null,
    updatedAt: null,
  };
}

/** 视频设计样例显式说明仅模拟抽帧，不把已有普通图片冒充真实视频处理结果。 */
export function getLlmVideoDesignDataset(): Dataset {
  return {
    ...getLlmDesignDataset(),
    id: LLM_VIDEO_DEMO_DATASET_ID,
    sceneIds: undefined,
    name: llmText("demoVideoDataset"),
    dataType: "VIDEO",
    description: llmText("demoVideoDescription"),
  };
}

/** 模拟派生帧代表数据集上传阶段的抽帧结果；项目直接使用已有帧，不二次筛帧。 */
export function getLlmVideoDesignSamples(
  page: number,
  pageSize: number,
): DatasetSampleListResult {
  const result = getLlmDesignSamples(page, pageSize);
  return {
    ...result,
    list: result.list.map((sample, index) => ({
      ...sample,
      id: sample.id + 100,
      sourceVideo: "road-design-video.mp4",
      timestamp: (page - 1) * pageSize + index,
    })),
  };
}
/** 同一份本地素材同时服务项目创建和数据集查看，样本ID稳定且不依赖文件名。 */
export function getLlmDesignSamples(
  page: number,
  pageSize: number,
): DatasetSampleListResult {
  return {
    list: IMAGE_ANNOTATION_SAMPLES.slice(
      (page - 1) * pageSize,
      page * pageSize,
    ).map((sample, index) => ({
      id: 9_200_100 + (page - 1) * pageSize + index,
      name: sample.imageName,
      imagePath: sample.imageUrl,
      width: sample.imageWidth,
      height: sample.imageHeight,
      filePath: sample.imageName,
    })),
    total: IMAGE_ANNOTATION_SAMPLES.length,
    page,
    pageSize,
  };
}
