import { onScopeDispose, ref, watch, type Ref } from "vue";

/** 播放头预览与确认帧分离；单个解码运行时只保留最新请求。 */
export function useScrubSeek(
  source: Ref<unknown>,
  seek: (frame: number) => Promise<unknown>,
) {
  const previewFrame = ref<number>();
  let pending: number | undefined;
  let running = false;
  let generation = 0;
  /** 切换会话后旧解码结果不得清理新会话的预览。 */
  function reset(): void {
    generation++;
    pending = undefined;
    previewFrame.value = undefined;
    running = false;
  }
  watch(source, reset, { flush: "sync" });
  onScopeDispose(reset);
  /** 输入立即反馈，跳过中间位置但保证最后一次定位不会丢失。 */
  async function request(frame: number): Promise<void> {
    if (!source.value) return;
    previewFrame.value = frame;
    pending = frame;
    if (running) return;
    running = true;
    const current = generation;
    try {
      while (pending !== undefined && current === generation) {
        const target = pending;
        pending = undefined;
        await seek(target);
        // 同一源帧内的重复指针事件无需再次解码。
        if (pending === target) pending = undefined;
      }
    } finally {
      if (current === generation) {
        pending = undefined;
        previewFrame.value = undefined;
        running = false;
      }
    }
  }
  return { previewFrame, request };
}
