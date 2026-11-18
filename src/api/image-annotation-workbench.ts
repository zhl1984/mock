import type { AnnotationFrameResource } from "@/views/image-annotation-workbench/types";
import { resolveSampleImageUrl } from "./dataset-image-url";
import { IMAGE_ANNOTATION_SAMPLES } from "./image-annotation-samples";
import { getLlmProject, getLlmWorkbenchContext } from "./llm-image-project";

/** 任务入口携带的真实上下文；传统独立设计器可不传。 */
export interface AnnotationTaskContext {
  projectId: string;
  taskId: string;
}

// 静态样本的多个帧共用加载请求；仅成功资源保留缓存，失败可重试。
const imageLoads = new Map<string, Promise<void>>();

/** 等待图片实际可用再解除画布加载态，加载失败不缓存错误。 */
function loadSampleImage(url: string): Promise<void> {
  const existing = imageLoads.get(url);
  if (existing) return existing;
  const request = new Promise<void>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Sample image failed to load"));
    image.src = url;
  }).catch((error: unknown) => {
    imageLoads.delete(url);
    throw error;
  });
  imageLoads.set(url, request);
  return request;
}

/**
 * 读取指定任务的实际图片与原图尺寸；传统任务继续使用既有静态样本。
 * 大模型视频按真实抽样帧逐样本加载，只存在当前图片的第1帧。
 * 无效LLM任务由业务API报错，不能回退到另一张演示图片。
 */
export async function loadAnnotationFrame(
  sampleId: string,
  frame: number,
  context?: AnnotationTaskContext,
): Promise<AnnotationFrameResource> {
  if (context && (await getLlmProject(context.projectId))) {
    if (frame !== 1) throw new Error("Invalid sampled image frame");
    const { sample } = await getLlmWorkbenchContext(
      context.projectId,
      context.taskId,
      sampleId,
    );
    const imageUrl = resolveSampleImageUrl(sample.imageUrl);
    if (!imageUrl) throw new Error("Sample image address is missing");
    await loadSampleImage(imageUrl);
    return {
      sampleId: sample.id,
      frame,
      sceneOffset: 0,
      imageUrl,
      imageName: sample.name,
      imageWidth: sample.imageWidth,
      imageHeight: sample.imageHeight,
    };
  }
  // 未识别为LLM项目的入口保持传统2D样本契约。
  const sample = IMAGE_ANNOTATION_SAMPLES.find((item) => item.id === sampleId);
  if (!sample || !Number.isInteger(frame) || frame < 1)
    throw new Error("Invalid annotation sample or frame");
  await loadSampleImage(sample.imageUrl);
  return {
    sampleId,
    frame,
    sceneOffset: 0,
    imageUrl: sample.imageUrl,
    imageName: sample.imageName,
    imageWidth: sample.imageWidth,
    imageHeight: sample.imageHeight,
  };
}
