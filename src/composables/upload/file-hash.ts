import type {
  FileHashProgress,
  FileHashRequest,
  FileHashResponse,
} from "@/composables/upload/file-hash.types";

type HashQueueItem = {
  taskId: string;
  requestId: string;
  file: File;
  onProgress?: (progress: FileHashProgress) => void;
  resolve: (sha256: string) => void;
  reject: (error: Error) => void;
  signal?: AbortSignal;
};

const queue: HashQueueItem[] = [];
let activeItem: HashQueueItem | null = null;
let worker: Worker | null = null;

/** 生成只用于当前页面消息关联的随机标识。 */
function createRequestId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(16).slice(2)}`
  );
}

/** 延迟创建模块 Worker，避免未使用上传功能时增加运行时开销。 */
function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./file-hash.worker.ts", import.meta.url), {
    type: "module",
  });
  worker.addEventListener("message", handleWorkerMessage);
  worker.addEventListener("error", handleWorkerError);
  return worker;
}

/** 当前任务结束后释放监听并启动队列中的下一项。 */
function finishActiveItem(): void {
  if (activeItem?.signal) {
    activeItem.signal.removeEventListener("abort", handleActiveAbort);
  }
  activeItem = null;
  startNextItem();
}

/** 串行启动 Hash 任务，避免多个大文件同时读取磁盘。 */
function startNextItem(): void {
  if (activeItem || queue.length === 0) return;
  activeItem = queue.shift() ?? null;
  if (!activeItem) return;
  if (activeItem.signal?.aborted) {
    activeItem.reject(new DOMException("File hash cancelled", "AbortError"));
    finishActiveItem();
    return;
  }
  activeItem.signal?.addEventListener("abort", handleActiveAbort, {
    once: true,
  });
  const request: FileHashRequest = {
    type: "start",
    taskId: activeItem.taskId,
    requestId: activeItem.requestId,
    file: activeItem.file,
  };
  getWorker().postMessage(request);
}

/** 将取消请求转发给 Worker，Worker 会在当前分块结束后停止。 */
function handleActiveAbort(): void {
  if (!activeItem) return;
  const request: FileHashRequest = {
    type: "cancel",
    taskId: activeItem.taskId,
    requestId: activeItem.requestId,
  };
  getWorker().postMessage(request);
}

/** 只处理当前 requestId 的回包，避免过期消息污染新任务。 */
function handleWorkerMessage(event: MessageEvent<FileHashResponse>): void {
  const response = event.data;
  if (
    !activeItem ||
    response.taskId !== activeItem.taskId ||
    response.requestId !== activeItem.requestId
  )
    return;

  if (response.type === "progress") {
    activeItem.onProgress?.(response);
    return;
  }
  if (response.type === "completed") {
    activeItem.resolve(response.sha256);
  } else if (response.type === "cancelled") {
    activeItem.reject(new DOMException("File hash cancelled", "AbortError"));
  } else {
    activeItem.reject(new Error(response.message));
  }
  finishActiveItem();
}

/** Worker 自身崩溃时拒绝当前任务并重建实例，后续任务仍可执行。 */
function handleWorkerError(event: ErrorEvent): void {
  activeItem?.reject(new Error(event.message || "File hash worker failed"));
  worker?.terminate();
  worker = null;
  finishActiveItem();
}

/** 将文件加入单任务 Hash 队列并返回完整文件 SHA-256。 */
export function hashFile(
  taskId: string,
  file: File,
  onProgress?: (progress: FileHashProgress) => void,
  signal?: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    queue.push({
      taskId,
      requestId: createRequestId(),
      file,
      onProgress,
      resolve,
      reject,
      signal,
    });
    startNextItem();
  });
}
