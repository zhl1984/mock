import type { AnnotationFrameResource } from "@/views/image-annotation-workbench/types";
import { IMAGE_ANNOTATION_SAMPLES } from "./image-annotation-samples";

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

/** 读取项目内置样本图片，静态样本各帧共用底图，不访问本地文件目录。 */
export async function loadAnnotationFrame(
  sampleId: string,
  frame: number,
): Promise<AnnotationFrameResource> {
  const sample = IMAGE_ANNOTATION_SAMPLES.find((item) => item.id === sampleId);
  if (!sample || !Number.isInteger(frame) || frame < 1)
    throw new Error("Invalid annotation sample or frame");
  await loadSampleImage(sample.imageUrl);
  // UI模拟每帧资源准备时间；共用缓存底图时仍能逐帧展示自动加载进度。
  await new Promise<void>((resolve) => window.setTimeout(resolve, 100));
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
