import type { AnnotationFrameResource } from "@/views/llm-image-annotation-workbench/types";
import { resolveSampleImageUrl } from "./dataset-image-url";
import { getLlmWorkbenchContext } from "./llm-image-project";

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

/** 加载任务当前样本的真实原图与尺寸；每个大模型样本只有一张图。 */
export async function loadLlmAnnotationFrame(
  sampleId: string,
  frame: number,
  context: { projectId: string; taskId: string },
): Promise<AnnotationFrameResource> {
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
