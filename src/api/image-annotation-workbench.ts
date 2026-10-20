import type { AnnotationFrameResource } from "@/views/image-annotation-workbench/types";

/** 加载单帧原型资源，返回当前样本、帧号和场景偏移；不访问业务后端。 */
export async function loadAnnotationFrame(
  sampleId: string,
  frame: number,
): Promise<AnnotationFrameResource> {
  // TODO：待后端提供帧资源协议后替换Mock，保留异步完成语义。
  await new Promise<void>((resolve) => window.setTimeout(resolve, 180));
  return { sampleId, frame, sceneOffset: (frame - 1) * 0.6 };
}
