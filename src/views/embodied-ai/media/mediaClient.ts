import type { IndexedVideo } from "./mp4Adapter";
import type { MediaRequest, MediaResponse } from "./frameDecoder.worker";

interface PendingRequest {
  id: number;
  resolve: (response: MediaResponse) => void;
  reject: (error: Error) => void;
}

/**
 * 一次媒体会话持有一个Worker；资源不进入标注模型、IDB或JSON。
 * 新请求显式拒绝旧Promise，迟到位图关闭，避免切Episode后串画面。
 * 使用方仅在seek resolve后更新confirmedDisplayedFrame，不能提前确认UI帧。
 */
export class MediaClient {
  private worker: Worker;
  private sequence = 0;
  private pending: PendingRequest | undefined;
  private disposed = false;

  constructor() {
    this.worker = new Worker(
      new URL("./frameDecoder.worker.ts", import.meta.url),
      { type: "module" },
    );
    this.worker.onmessage = (event: MessageEvent<MediaResponse>) => {
      const response = event.data;
      const pending = this.pending;
      if (!pending || pending.id !== response.requestId || this.disposed) {
        if (response.type === "frame") response.bitmap.close();
        return;
      }
      this.pending = undefined;
      if (response.type === "error")
        pending.reject(new Error(response.message));
      else pending.resolve(response);
    };
    this.worker.onerror = (event) => {
      this.pending?.reject(new Error(event.message || "Media worker failed"));
      this.pending = undefined;
    };
  }

  /** 新请求取消旧请求，所有失败都反馈给调用层而非静默留在loading。 */
  private request(request: MediaRequest): Promise<MediaResponse> {
    if (this.disposed)
      return Promise.reject(new Error("Media session disposed"));
    this.pending?.reject(
      new DOMException("Superseded media request", "AbortError"),
    );
    return new Promise((resolve, reject) => {
      this.pending = { id: request.requestId, resolve, reject };
      try {
        this.worker.postMessage(request);
      } catch (error) {
        this.pending = undefined;
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  /** 建立容器索引；此时尚未确认任何一张实际显示画面。 */
  async open(file: File): Promise<IndexedVideo> {
    const response = await this.request({
      type: "open",
      requestId: ++this.sequence,
      file,
    });
    if (response.type !== "ready")
      throw new Error("Unexpected media index response");
    return response.video;
  }

  /** 返回确切源帧的位图；画布drawImage后调用方必须close该位图。 */
  async seek(index: number): Promise<ImageBitmap> {
    const response = await this.request({
      type: "seek",
      requestId: ++this.sequence,
      index,
    });
    if (response.type !== "frame")
      throw new Error("Unexpected decoded frame response");
    return response.bitmap;
  }

  /** 终止Worker会释放解码器和文件引用，不等待已废弃的异步任务。 */
  dispose(): void {
    this.disposed = true;
    this.pending?.reject(
      new DOMException("Media session disposed", "AbortError"),
    );
    this.pending = undefined;
    this.worker.terminate();
  }
}
