/** Blob 不接收共享内存视图，明确限制为普通 ArrayBuffer 的字节视图。 */
export type DownloadBuffer = ArrayBuffer | Uint8Array<ArrayBuffer> | Blob;

/** 独立作用域仅保留 URL，延迟任务无需持有下载输入或临时链接。 */
function scheduleUrlRelease(url: string): void {
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * 将二进制交给浏览器下载；文件名包含扩展名，MIME 缺省保留 Blob 类型。
 * 返回仅代表已触发下载，不代表磁盘保存完成；异常向调用方传播。
 */
export function downloadBuffer(
  buffer: DownloadBuffer,
  fileName: string,
  mimeType?: string,
): void {
  // 参数错误在分配 Object URL 之前拒绝，避免无效下载占用内存。
  if (!fileName.trim()) throw new Error("fileName must not be blank");
  const type =
    mimeType ??
    (buffer instanceof Blob ? buffer.type : "application/octet-stream");
  // Blob 原生识别视图偏移，不能改传 buffer.buffer，否则会下载额外字节。
  const blob =
    buffer instanceof Blob && buffer.type === type
      ? buffer
      : new Blob([buffer], { type });
  const link = document.createElement("a");
  // 链接创建失败时尚未分配 URL；此后所有 DOM 操作都处于回收保护中。
  const url = URL.createObjectURL(blob);
  let triggered = false;
  try {
    link.href = url;
    link.download = fileName;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
    triggered = true;
  } finally {
    link.remove();
    // 延迟回收允许浏览器继续读取；失败时立即释放并保留原始异常。
    if (triggered) scheduleUrlRelease(url);
    else URL.revokeObjectURL(url);
  }
}

export const downloadUtils = { downloadBuffer };
export type DownloadUtils = typeof downloadUtils;
