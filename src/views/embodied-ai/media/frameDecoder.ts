import { decodeWindow, type IndexedVideo } from "./mp4Adapter";

/** 等待解码队列释放容量，取消/错误时同时解除监听，不留下悬挂任务。 */
function waitForCapacity(
  decoder: VideoDecoder,
  signal: AbortSignal,
): Promise<void> {
  if (decoder.decodeQueueSize < 8) return Promise.resolve();
  return new Promise((resolve, reject) => {
    /** 输出与取消共享清理入口，避免旧请求继续占用解码器监听。 */
    function cleanup(): void {
      decoder.removeEventListener("dequeue", handleDequeue);
      signal.removeEventListener("abort", handleAbort);
    }
    /** 一次队列释放允许继续输入；不flush中间GOP而破坏B帧依赖。 */
    function handleDequeue(): void {
      cleanup();
      resolve();
    }
    /** 将取消原因传回调用方；页面保留上次确认显示帧。 */
    function handleAbort(): void {
      cleanup();
      reject(signal.reason);
    }
    decoder.addEventListener("dequeue", handleDequeue, { once: true });
    signal.addEventListener("abort", handleAbort, { once: true });
    if (signal.aborted) handleAbort();
  });
}

/**
 * 解码完整IDR窗口，只返回timestamp精确匹配的真实VideoFrame。
 * 不匹配的帧立即close，内存不随视频时长增长；调用方负责关闭返回帧。
 * 返回前再次检查取消，旧寻帧不会以“成功”更新新的Episode画面。
 * 此函数需要真实浏览器验证；类型/模拟测试不能证明画面精度。
 */
export async function decodeSourceFrame(
  file: Blob,
  video: IndexedVideo,
  index: number,
  signal?: AbortSignal,
): Promise<VideoFrame> {
  signal?.throwIfAborted();
  if (typeof VideoDecoder === "undefined")
    throw new Error("This browser does not support VideoDecoder");
  const window = decodeWindow(video, index);
  const frame = video.table.frames[index]!;
  const timestamp = Math.round(
    (frame.ptsTicks / video.table.timescale) * 1_000_000,
  );
  const config: VideoDecoderConfig = {
    codec: video.codec,
    codedWidth: video.width,
    codedHeight: video.height,
    description: video.description,
  };
  const support = await VideoDecoder.isConfigSupported(config);
  signal?.throwIfAborted();
  if (!support.supported)
    throw new Error(`Unsupported decoder configuration: ${video.codec}`);
  const controller = new AbortController();
  let output: VideoFrame | undefined;
  let failure: Error | undefined;
  /** 解码错误和外部取消都停止输入，关闭已保留帧由finally统一负责。 */
  function handleAbort(): void {
    controller.abort(signal?.reason);
  }
  signal?.addEventListener("abort", handleAbort, { once: true });
  const timer = setTimeout(
    () => controller.abort(new Error("Source frame decoding timed out")),
    30000,
  );
  const decoder = new VideoDecoder({
    output: (decoded) => {
      if (decoded.timestamp !== timestamp || controller.signal.aborted) {
        decoded.close();
        return;
      }
      if (output) {
        decoded.close();
        failure = new Error(
          "Decoder produced ambiguous duplicate frame timestamp",
        );
        controller.abort(failure);
        return;
      }
      output = decoded;
    },
    error: (error) => {
      failure = error;
      controller.abort(error);
    },
  });
  /** 取消时close令flush立即失败，不等待已作废的媒体任务。 */
  function closeDecoder(): void {
    if (decoder.state !== "closed") decoder.close();
  }
  controller.signal.addEventListener("abort", closeDecoder, { once: true });
  try {
    controller.signal.throwIfAborted();
    decoder.configure(config);
    for (const sample of window) {
      controller.signal.throwIfAborted();
      await waitForCapacity(decoder, controller.signal);
      const data = await file
        .slice(sample.offset, sample.offset + sample.size)
        .arrayBuffer();
      controller.signal.throwIfAborted();
      decoder.decode(
        new EncodedVideoChunk({
          type: sample.sync ? "key" : "delta",
          timestamp: Math.round(
            (sample.ptsTicks / video.table.timescale) * 1_000_000,
          ),
          data,
        }),
      );
    }
    await decoder.flush();
    controller.signal.throwIfAborted();
    if (failure) throw failure;
    if (!output)
      throw new Error("Decoder did not output requested source frame");
    if (
      output.displayWidth !== video.width ||
      output.displayHeight !== video.height
    )
      throw new Error("Decoder display dimensions differ from indexed image");
    const result = output;
    output = undefined;
    return result;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", handleAbort);
    controller.signal.removeEventListener("abort", closeDecoder);
    closeDecoder();
    output?.close();
  }
}
