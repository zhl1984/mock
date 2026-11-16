import { onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import {
  getMultimodalDesign,
  performMultimodalAction,
  downloadMultimodalResult,
} from "@/api/multimodal-design";
import type {
  DesignAction,
  DesignState,
  PublishedResult,
} from "@/api/multimodal-design";

/** 页面仅编排API、加载和模拟时钟，数据规则集中在业务API领域层。 */
export function useMultimodalDesign() {
  const { t } = useI18n();
  const state = shallowRef<DesignState | null>(null);
  const conflict = ref(false);
  const loading = ref(false),
    busy = ref(false),
    error = ref("");
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  /** 重新读取快照，不在加载失败时造出成功状态。 */
  async function load(): Promise<void> {
    loading.value = true;
    error.value = "";
    conflict.value = false;
    try {
      state.value = await getMultimodalDesign();
      schedule();
    } catch (failure: unknown) {
      error.value = describeError(failure, "loadFailed");
    } finally {
      loading.value = false;
    }
  }
  /** 领域错误通过同一语言包显示，未知文件错误保留实际原因方便排查。 */
  function describeError(failure: unknown, fallback: string): string {
    const code = failure instanceof Error ? failure.message : fallback;
    const key = `multimodal.errors.${code}`;
    return t(key) === key
      ? failure instanceof Error
        ? failure.message
        : t(`multimodal.errors.${fallback}`)
      : t(key);
  }
  /** 写入成功才整体替换快照，失败保留当前页面和子组件草稿。 */
  async function dispatch(action: DesignAction): Promise<void> {
    if (!state.value || busy.value || conflict.value) return;
    busy.value = true;
    try {
      state.value = await performMultimodalAction(state.value, action);
      if (action.type !== "advance") message.success(t("multimodal.saved"));
    } catch (failure: unknown) {
      // 并发快照冲突暂停演示时钟，等待明确重载，避免旧状态反复覆盖或报错。
      if (failure instanceof Error && failure.message === "conflict")
        conflict.value = true;
      message.error(describeError(failure, "saveFailed"));
    } finally {
      busy.value = false;
      schedule();
    }
  }
  /** 每次只模拟一个帧处理；离开页面后停止时钟，真实停止状态经API保存。 */
  function schedule(): void {
    clearTimeout(timer);
    if (
      disposed ||
      conflict.value ||
      !state.value?.batches.some((batch) => batch.status === "running")
    )
      return;
    timer = setTimeout(() => {
      const batch = state.value?.batches.find(
        (item) => item.status === "running",
      );
      if (batch && !busy.value)
        void dispatch({ type: "advance", batchId: batch.id });
      else schedule();
    }, 900);
  }
  /** 下载仅限当前快照存在的正式版本，过程草稿不参与导出。 */
  function exportResult(
    result: PublishedResult,
    format: "native" | "coco" | "yolo",
  ): void {
    if (!state.value?.published.some((item) => item.id === result.id)) return;
    downloadMultimodalResult(result, format);
    message.success(t("multimodal.exported"));
  }
  onMounted(load);
  onBeforeUnmount(() => {
    disposed = true;
    clearTimeout(timer);
  });
  return {
    state,
    loading,
    busy,
    error,
    conflict,
    load,
    dispatch,
    exportResult,
  };
}
