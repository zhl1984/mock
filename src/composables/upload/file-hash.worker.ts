/// <reference lib="webworker" />

import { createSHA256 } from "hash-wasm";

import type {
  FileHashRequest,
  FileHashResponse,
} from "@/composables/upload/file-hash.types";

const HASH_CHUNK_SIZE = 8 * 1024 * 1024;
const cancelledRequests = new Set<string>();

/** 组合任务和请求标识，避免旧取消消息影响同一任务的新一轮校验。 */
function getRequestKey(taskId: string, requestId: string): string {
  return `${taskId}:${requestId}`;
}

/** 向主线程发送带稳定任务标识的 Hash 结果。 */
function postHashMessage(message: FileHashResponse): void {
  self.postMessage(message);
}

/** 分块读取文件并增量计算 SHA-256，避免内存随文件大小线性增长。 */
async function calculateFileHash(
  taskId: string,
  requestId: string,
  file: File,
): Promise<void> {
  const requestKey = getRequestKey(taskId, requestId);
  const hash = await createSHA256();
  hash.init();

  try {
    for (let offset = 0; offset < file.size; offset += HASH_CHUNK_SIZE) {
      // 每片读取前检查取消状态，取消后不再触碰后续磁盘内容。
      if (cancelledRequests.has(requestKey)) {
        postHashMessage({ type: "cancelled", taskId, requestId });
        return;
      }
      const end = Math.min(file.size, offset + HASH_CHUNK_SIZE);
      const buffer = await file.slice(offset, end).arrayBuffer();
      hash.update(new Uint8Array(buffer));
      const loaded = end;
      postHashMessage({
        type: "progress",
        taskId,
        requestId,
        loaded,
        total: file.size,
        percent: file.size > 0 ? Math.round((loaded / file.size) * 100) : 100,
      });
    }

    // 空文件仍生成标准 SHA-256，由后端的正整数大小规则决定是否接受。
    postHashMessage({
      type: "completed",
      taskId,
      requestId,
      sha256: hash.digest("hex").toLowerCase(),
    });
  } catch (error: unknown) {
    postHashMessage({
      type: "error",
      taskId,
      requestId,
      message: error instanceof Error ? error.message : "File hash failed",
    });
  } finally {
    cancelledRequests.delete(requestKey);
  }
}

self.addEventListener("message", (event: MessageEvent<FileHashRequest>) => {
  const request = event.data;
  const requestKey = getRequestKey(request.taskId, request.requestId);
  if (request.type === "cancel") {
    cancelledRequests.add(requestKey);
    return;
  }
  void calculateFileHash(request.taskId, request.requestId, request.file);
});

export {};
