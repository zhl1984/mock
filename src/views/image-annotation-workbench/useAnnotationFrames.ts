import { computed, onBeforeUnmount, ref, watch, type Ref } from "vue";
import { loadAnnotationFrame } from "@/api/image-annotation-workbench";
import type { AnnotationFrameResource } from "./types";

/**
 * 管理当前样本加载缓存、顺序预加载及快切后的请求隔离。
 * 只有API完成才记为已加载；游标位置不代表资源可用于绘制。
 * 自动预加载不移动游标，不打断用户正在查看或标注的帧。
 */
export function useAnnotationFrames(
  sampleId: Ref<string>,
  totalFrames: number,
  loadFrame: typeof loadAnnotationFrame = loadAnnotationFrame,
) {
  const currentFrame = ref(1);
  const autoLoad = ref(false);
  const resources = ref<Record<number, AnnotationFrameResource>>({});
  const failedFrames = ref<number[]>([]);
  const pending = new Map<string, Promise<void>>();
  let generation = 0;
  let autoRun = 0;
  let disposed = false;
  const loadedFrames = computed(() => Object.keys(resources.value).map(Number));
  const resource = computed(() => resources.value[currentFrame.value]);
  const failed = computed(() =>
    failedFrames.value.includes(currentFrame.value),
  );
  const loading = computed(() => !resource.value && !failed.value);

  /**
   * 缓存与自动加载共享请求，返回结果只能写入发起时的样本会话。
   * 相同样本相同帧的在途请求复用，失败移出队列后允许重试。
   * generation即使样本ID切走又切回也不同，避免迟到响应覆盖新会话。
   */
  async function ensureFrame(frame: number): Promise<void> {
    if (disposed || frame < 1 || frame > totalFrames || resources.value[frame])
      return;
    const sample = sampleId.value;
    const token = generation;
    const key = `${token}:${frame}`;
    const existing = pending.get(key);
    if (existing) return existing;
    failedFrames.value = failedFrames.value.filter((item) => item !== frame);
    const request = loadFrame(sample, frame)
      .then((loaded) => {
        // 旧样本或已卸载的请求不再改变当前资源及界面状态。
        if (!disposed && generation === token)
          resources.value = { ...resources.value, [frame]: loaded };
      })
      .catch(() => {
        // 失败留给当前帧的重试入口；预加载可继续尝试后面的帧。
        if (!disposed && generation === token)
          failedFrames.value = [...failedFrames.value, frame];
      })
      .finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  }

  /** 自动加载按帧号递增；关闭或换样本使后续调度失效。 */
  async function loadInOrder(): Promise<void> {
    const run = ++autoRun;
    for (let frame = 1; frame <= totalFrames; frame++) {
      if (disposed || !autoLoad.value || run !== autoRun) return;
      await ensureFrame(frame);
    }
  }

  /** 切帧先移动游标，资源未完成时禁止在旧底图上绘制。 */
  function moveToFrame(frame: number): void {
    if (!Number.isFinite(frame)) return;
    currentFrame.value = Math.max(1, Math.min(totalFrames, Math.floor(frame)));
    void ensureFrame(currentFrame.value);
  }

  watch(
    sampleId,
    () => {
      // 先失效旧调度和响应，再请求新样本首帧。
      generation++;
      autoRun++;
      resources.value = {};
      failedFrames.value = [];
      currentFrame.value = 1;
      void ensureFrame(1);
      if (autoLoad.value) void loadInOrder();
    },
    { immediate: true, flush: "sync" },
  );
  watch(
    autoLoad,
    (enabled) => {
      if (enabled) void loadInOrder();
      else autoRun++;
    },
    { flush: "sync" },
  );
  onBeforeUnmount(() => {
    disposed = true;
    generation++;
    autoRun++;
  });

  return {
    currentFrame,
    autoLoad,
    loadedFrames,
    resource,
    loading,
    failed,
    ensureFrame,
    moveToFrame,
  };
}
