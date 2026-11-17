import { onBeforeUnmount, ref, watch, type Ref } from "vue";

export const RERANK_SCAN_DURATION = 1800;

/** 扫描按完整周期收尾，仅延迟卡片离场，不修改真实任务、分数或选择。 */
export function useRerankScan(
  ids: Readonly<Ref<string[]>>,
  activeId: Readonly<Ref<string | null | undefined>>,
  scope: Readonly<Ref<string>>,
) {
  const scanningIds = ref<string[]>([]);
  const displayIds = ref<string[]>([]);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let currentScope = scope.value;

  /** 未完成扫描的卡片暂留原位；全部收尾后采用实际结果顺序。 */
  function syncDisplay() {
    const visible = new Set([...ids.value, ...scanningIds.value]);
    displayIds.value = scanningIds.value.length
      ? [
          ...new Set([
            ...displayIds.value.filter((id) => visible.has(id)),
            ...ids.value,
          ]),
        ]
      : [...ids.value];
  }

  /** 服务仍在处理同一图片则续扫，否则在本轮到达卡片底部后移除。 */
  function finishPass(id: string) {
    timers.delete(id);
    if (activeId.value === id && ids.value.includes(id)) {
      timers.set(
        id,
        setTimeout(() => finishPass(id), RERANK_SCAN_DURATION),
      );
      return;
    }
    scanningIds.value = scanningIds.value.filter((value) => value !== id);
    syncDisplay();
  }

  /** 查询、任务或分页变化立即清理，避免旧扫描出现在新范围中。 */
  function reset() {
    timers.forEach((timer) => clearTimeout(timer));
    timers.clear();
    scanningIds.value = [];
  }

  watch(
    [ids, activeId, scope],
    () => {
      if (currentScope !== scope.value) {
        reset();
        currentScope = scope.value;
        displayIds.value = [...ids.value];
      }
      const id = activeId.value;
      // 只为接口实际报告、且位于当前页的样本启动动效。
      if (id && ids.value.includes(id) && !timers.has(id)) {
        scanningIds.value = [...scanningIds.value, id];
        timers.set(
          id,
          setTimeout(() => finishPass(id), RERANK_SCAN_DURATION),
        );
      }
      syncDisplay();
    },
    { immediate: true },
  );
  onBeforeUnmount(reset);
  return { scanningIds, displayIds };
}
