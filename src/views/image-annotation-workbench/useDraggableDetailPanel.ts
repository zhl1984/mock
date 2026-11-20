import {
  computed,
  onBeforeUnmount,
  ref,
  watch,
  type CSSProperties,
  type Ref,
} from "vue";

type Point = { x: number; y: number };
type PanelLayout = Point & { width: number; height: number };

/** 在画布内移动属性卡片，尺寸变化只校正界面位置，不修改标注数据。 */
export function useDraggableDetailPanel(
  canvas: () => HTMLElement | undefined,
  slot: Ref<HTMLElement | undefined>,
) {
  const layout = ref<PanelLayout>();
  const position = ref<Point>();
  const dragging = ref(false);
  let observer: ResizeObserver | undefined;
  let drag:
    | {
        pointerId: number;
        clientX: number;
        clientY: number;
        origin: Point;
        header: HTMLElement;
      }
    | undefined;

  /** 使用真实卡片高度限制四边；矮画布下卡片自身由 max-height 提供滚动。 */
  function updateLayout(): void {
    const area = canvas()?.getBoundingClientRect();
    const container = slot.value;
    const parent = container?.offsetParent;
    const card = container?.firstElementChild;
    if (!area || !container || !(parent instanceof HTMLElement) || !card)
      return;
    const parentRect = parent.getBoundingClientRect();
    const width = Math.min(330, area.width);
    const height = area.height;
    const maxX = Math.max(0, area.width - width);
    const maxY = Math.max(0, height - card.getBoundingClientRect().height);
    const x = Math.min(maxX, Math.max(0, position.value?.x ?? maxX));
    const y = Math.min(maxY, Math.max(0, position.value?.y ?? 0));
    // 只有用户移动后才保存相对坐标，默认停靠位置继续跟随画布右上角。
    if (position.value) position.value = { x, y };
    layout.value = {
      x: area.left - parentRect.left - parent.clientLeft + x,
      y: area.top - parentRect.top - parent.clientTop + y,
      width,
      height,
    };
  }

  /** 拖动时捕获指针的位移，并把超出画布的坐标钳回可用区域。 */
  function move(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId) return;
    position.value = {
      x: drag.origin.x + event.clientX - drag.clientX,
      y: drag.origin.y + event.clientY - drag.clientY,
    };
    updateLayout();
  }

  /** 释放或取消拖动时移除全局监听，关闭面板也不会遗留拖动状态。 */
  function stop(): void {
    const previous = drag;
    drag = undefined;
    dragging.value = false;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    if (previous?.header.hasPointerCapture?.(previous.pointerId))
      previous.header.releasePointerCapture(previous.pointerId);
  }

  /** 忽略其他指针的释放，避免多点触摸中断正在移动的卡片。 */
  function finish(event: PointerEvent): void {
    if (event.pointerId === drag?.pointerId) stop();
  }

  /** 标题事件由属性组件转交；按钮不参与拖动，主指针才可启动。 */
  function start(event: PointerEvent): void {
    if (
      event.button !== 0 ||
      event.isPrimary === false ||
      !canvas() ||
      !slot.value
    )
      return;
    updateLayout();
    const area = canvas()!.getBoundingClientRect();
    const card = slot.value.firstElementChild?.getBoundingClientRect();
    if (!card || !(event.currentTarget instanceof HTMLElement)) return;
    stop();
    event.preventDefault();
    drag = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      origin: { x: card.left - area.left, y: card.top - area.top },
      header: event.currentTarget,
    };
    dragging.value = true;
    drag.header.setPointerCapture?.(event.pointerId);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  // 观察画布和卡片，覆盖时间轴、PRD 宿主、对象属性数量及窗口的变化。
  watch(
    [canvas, slot],
    () => {
      stop();
      observer?.disconnect();
      if (!canvas() || !slot.value) return;
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(updateLayout);
        observer.observe(canvas()!);
        const card = slot.value.firstElementChild;
        if (card) observer.observe(card);
      }
      updateLayout();
    },
    { flush: "post" },
  );
  onBeforeUnmount(() => {
    stop();
    observer?.disconnect();
  });

  const style = computed<CSSProperties | undefined>(() => {
    if (!layout.value) return undefined;
    return {
      left: `${layout.value.x}px`,
      top: `${layout.value.y}px`,
      right: "auto",
      bottom: "auto",
      width: `${layout.value.width}px`,
      height: `${layout.value.height}px`,
    };
  });
  return { style, dragging, start, stop };
}
