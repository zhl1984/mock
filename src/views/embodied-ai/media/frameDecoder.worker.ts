import { indexMp4, type IndexedVideo } from "./mp4Adapter";
import { decodeSourceFrame } from "./frameDecoder";

export type MediaRequest =
  | { type: "open"; requestId: number; file: File }
  | { type: "seek"; requestId: number; index: number }
  | { type: "dispose"; requestId: number };
export type MediaResponse =
  | { type: "ready"; requestId: number; video: IndexedVideo }
  | { type: "frame"; requestId: number; index: number; bitmap: ImageBitmap }
  | { type: "error"; requestId: number; message: string };
interface WorkerEndpoint {
  onmessage: ((event: MessageEvent<MediaRequest>) => void) | null;
  postMessage(message: MediaResponse, transfer?: Transferable[]): void;
}
// 仅声明本Worker使用的消息接口，避免DOM与WebWorker全局lib类型冲突。
const endpoint = self as unknown as WorkerEndpoint;
let source: File | undefined;
let indexed: IndexedVideo | undefined;
let operation: AbortController | undefined;
let generation = 0;

/** 任何新操作取消旧请求，响应必须与当前generation一致才允许发送。 */
async function handleRequest(request: MediaRequest): Promise<void> {
  const current = ++generation;
  operation?.abort(
    new DOMException("Superseded media operation", "AbortError"),
  );
  const controller = new AbortController();
  operation = controller;
  if (request.type === "dispose") {
    source = undefined;
    indexed = undefined;
    return;
  }
  try {
    if (request.type === "open") {
      source = undefined;
      indexed = undefined;
      const video = await indexMp4(request.file, controller.signal);
      if (current !== generation) return;
      source = request.file;
      indexed = video;
      endpoint.postMessage({
        type: "ready",
        requestId: request.requestId,
        video,
      });
      return;
    }
    if (!source || !indexed) throw new Error("Source video is not ready");
    const frame = await decodeSourceFrame(
      source,
      indexed,
      request.index,
      controller.signal,
    );
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(frame);
    } finally {
      frame.close();
    }
    // 转换位图也可能异步跨越Episode切换，迟到结果必须释放。
    if (current !== generation) {
      bitmap.close();
      return;
    }
    endpoint.postMessage(
      {
        type: "frame",
        requestId: request.requestId,
        index: request.index,
        bitmap,
      },
      [bitmap],
    );
  } catch (error) {
    if (current === generation)
      endpoint.postMessage({
        type: "error",
        requestId: request.requestId,
        message: error instanceof Error ? error.message : String(error),
      });
  }
}
endpoint.onmessage = (event) => {
  void handleRequest(event.data);
};
