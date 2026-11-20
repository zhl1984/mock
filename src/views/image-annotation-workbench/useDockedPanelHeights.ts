import { onBeforeUnmount, ref, watch, type Ref } from "vue";

/** 比例分配可用高度，达不到200px的区域先固定下限，其余区域继续分配。 */
export function fitPanelHeights(
  weights: number[],
  available: number,
): number[] {
  const result = weights.map(() => 0);
  let remaining = Math.max(available, weights.length * 200);
  let indexes = weights.map((_, index) => index);
  while (indexes.length) {
    const sum = indexes.reduce(
      (total, index) => total + Math.max(1, weights[index]!),
      0,
    );
    const limited = indexes.filter(
      (index) => (remaining * Math.max(1, weights[index]!)) / sum < 200,
    );
    if (!limited.length) {
      for (const index of indexes)
        result[index] = (remaining * Math.max(1, weights[index]!)) / sum;
      break;
    }
    for (const index of limited) {
      result[index] = 200;
      remaining -= 200;
    }
    indexes = indexes.filter((index) => !limited.includes(index));
  }
  return result;
}

/** 三端相邻停靠区域共享12px分隔条，拖动只在两区之间转移高度。 */
export function useDockedPanelHeights(
  container: Ref<HTMLElement | undefined>,
  keys: () => string[],
) {
  const heights = ref<Record<string, number>>({});
  let observer: ResizeObserver | undefined;
  let drag:
    | {
        pointerId: number;
        y: number;
        index: number;
        before: number;
        after: number;
        handle: HTMLElement;
      }
    | undefined;

  /** 内容超出可用高度时保留最小高度，让外层视口滚动而非挤压标题和表单。 */
  function updateHeights(): void {
    const area = container.value;
    const names = keys();
    if (!area || !names.length || area.clientHeight <= 0) return;
    const available = area.clientHeight - (names.length - 1) * 12;
    const sizes = fitPanelHeights(
      names.map((key) => heights.value[key] ?? available / names.length),
      available,
    );
    heights.value = Object.fromEntries(
      names.map((key, index) => [key, sizes[index]!]),
    );
  }

  /** 用固定的相邻键写入两区高度，保持其他区域不变。 */
  function setPair(
    index: number,
    before: number,
    after: number,
    delta: number,
  ): void {
    const names = keys();
    const first = names[index];
    const second = names[index + 1];
    if (!first || !second) return;
    const transfer = Math.min(after - 200, Math.max(200 - before, delta));
    heights.value = {
      ...heights.value,
      [first]: before + transfer,
      [second]: after - transfer,
    };
  }

  /** 左键拖动只更新高度，不触发卡片内部对象选择或输入。 */
  function move(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    setPair(drag.index, drag.before, drag.after, event.clientY - drag.y);
  }

  /** 结束后释放捕获及窗口事件，失焦与区域变化也走同一清理。 */
  function stop(): void {
    const previous = drag;
    drag = undefined;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    window.removeEventListener("blur", stop);
    previous?.handle.removeEventListener("lostpointercapture", finish);
    if (previous?.handle.hasPointerCapture?.(previous.pointerId))
      previous.handle.releasePointerCapture(previous.pointerId);
  }

  /** 忽略其他指针释放，避免多指输入中断当前操作。 */
  function finish(event: PointerEvent): void {
    if (drag?.pointerId === event.pointerId) stop();
  }

  /** 当前分隔条只对应上下两区，按下时记录高度基准以免累积误差。 */
  function start(event: PointerEvent, index: number): void {
    if (
      event.button !== 0 ||
      event.isPrimary === false ||
      !(event.currentTarget instanceof HTMLElement)
    )
      return;
    stop();
    updateHeights();
    const names = keys();
    const before = heights.value[names[index]!];
    const after = heights.value[names[index + 1]!];
    if (before === undefined || after === undefined) return;
    event.preventDefault();
    drag = {
      pointerId: event.pointerId,
      y: event.clientY,
      index,
      before,
      after,
      handle: event.currentTarget,
    };
    drag.handle.setPointerCapture?.(event.pointerId);
    drag.handle.addEventListener("lostpointercapture", finish);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", stop);
  }

  /** 分隔条可用上下方向键微调，采用与鼠标相同的200px边界。 */
  function handleKeydown(event: KeyboardEvent, index: number): void {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const names = keys();
    const before = heights.value[names[index]!];
    const after = heights.value[names[index + 1]!];
    if (before !== undefined && after !== undefined)
      setPair(index, before, after, event.key === "ArrowUp" ? -10 : 10);
  }

  watch(
    [container, keys],
    () => {
      stop();
      observer?.disconnect();
      updateHeights();
      if (container.value && typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(updateHeights);
        observer.observe(container.value);
      }
    },
    { flush: "post" },
  );
  onBeforeUnmount(() => {
    stop();
    observer?.disconnect();
  });
  return { heights, start, handleKeydown };
}
