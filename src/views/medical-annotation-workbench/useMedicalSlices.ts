import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import {
  getMedicalSliceUrl,
  MEDICAL_SLICE_COUNT,
} from "@/api/medical-annotation-mock";

/** 按需加载层并预取附近层，成功/失败分别记录，不把预计缓存当成已加载。 */
export function useMedicalSlices() {
  const currentSlice = ref(8);
  const loaded = shallowRef(new Set<number>());
  const failures = shallowRef(new Set<number>());
  const pending = new Map<number, HTMLImageElement>();
  let disposed = false;
  const imageUrl = computed(() => getMedicalSliceUrl(currentSlice.value));
  const loading = computed(
    () =>
      !loaded.value.has(currentSlice.value) &&
      !failures.value.has(currentSlice.value),
  );
  const failed = computed(() => failures.value.has(currentSlice.value));

  /** 单层请求去重；回调仅更新该层状态，不替换当前层地址。 */
  function loadSlice(slice: number): void {
    if (
      slice < 1 ||
      slice > MEDICAL_SLICE_COUNT ||
      loaded.value.has(slice) ||
      pending.has(slice) ||
      failures.value.has(slice)
    )
      return;
    const image = new Image();
    pending.set(slice, image);
    image.onload = () => {
      pending.delete(slice);
      if (!disposed) loaded.value = new Set([...loaded.value, slice]);
    };
    image.onerror = () => {
      pending.delete(slice);
      if (!disposed) failures.value = new Set([...failures.value, slice]);
    };
    image.src = getMedicalSliceUrl(slice);
  }

  /** 预取保持小窗口，黑色仍真实表示尚未请求或未成功的层。 */
  function preload(): void {
    loadSlice(currentSlice.value);
    for (let offset = 1; offset <= 5; offset++) {
      loadSlice(currentSlice.value + offset);
      loadSlice(currentSlice.value - offset);
    }
  }

  /** 滚轮、键盘及拖动统一约束到有效层，避免越界和非数值输入。 */
  function moveToSlice(slice: number): void {
    if (!Number.isFinite(slice)) return;
    currentSlice.value = Math.max(
      1,
      Math.min(MEDICAL_SLICE_COUNT, Math.round(slice)),
    );
  }

  /** 失败重试只清除当前层失败标记，不丢失已加载的其他层。 */
  function retry(): void {
    const next = new Set(failures.value);
    next.delete(currentSlice.value);
    failures.value = next;
    preload();
  }
  watch(currentSlice, preload, { immediate: true });
  onBeforeUnmount(() => {
    disposed = true;
    // 已离开页面的图片回调不能再写组件状态。
    pending.forEach((image) => {
      image.onload = null;
      image.onerror = null;
    });
    pending.clear();
  });
  return {
    currentSlice,
    loaded,
    imageUrl,
    loading,
    failed,
    moveToSlice,
    retry,
  };
}
