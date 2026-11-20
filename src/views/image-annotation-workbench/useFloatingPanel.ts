import {
  computed,
  onBeforeUnmount,
  reactive,
  ref,
  watch,
  type CSSProperties,
  type Ref,
} from "vue";
import {
  constrainPanelBounds,
  resizePanelBounds,
  type PanelBounds,
  type PanelResizeEdge,
} from "./floatingPanel";

export interface FloatingPanelState {
  bounds?: PanelBounds;
  manualSize: boolean;
}

/** 悬窗默认320px宽、画布等高，手动移动和缩放只影响当前界面会话。 */
export function useFloatingPanel(
  canvas: () => HTMLElement | undefined,
  element: Ref<HTMLElement | undefined>,
  state: FloatingPanelState = reactive({ manualSize: false }),
) {
  const bounds = computed({
    get: () => state.bounds,
    set: (value: PanelBounds | undefined) => {
      state.bounds = value;
    },
  });
  const interacting = ref(false);
  let observer: ResizeObserver | undefined;
  let drag:
    | {
        pointerId: number;
        x: number;
        y: number;
        origin: PanelBounds;
        handle: HTMLElement;
        edge?: PanelResizeEdge;
      }
    | undefined;

  /** 用画布局部坐标定位，初始右上停靠，画布缩小时校正越界。 */
  function updateBounds(): void {
    const area = canvas()?.getBoundingClientRect();
    if (!area || area.width <= 0 || area.height <= 0) return;
    const initialWidth = Math.min(320, area.width);
    const previous = bounds.value;
    bounds.value = constrainPanelBounds(
      previous
        ? {
            ...previous,
            height: state.manualSize ? previous.height : area.height,
          }
        : {
            x: Math.max(0, area.width - initialWidth),
            y: 0,
            width: initialWidth,
            height: area.height,
          },
      area,
    );
  }

  /** 同一指针只执行移动或八方向缩放中的一种，不修改内部表单。 */
  function move(event: PointerEvent): void {
    const area = canvas()?.getBoundingClientRect();
    if (!drag || drag.pointerId !== event.pointerId || !area) return;
    event.preventDefault();
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (drag.edge) {
      state.manualSize = true;
      bounds.value = resizePanelBounds(drag.origin, drag.edge, dx, dy, area);
    } else {
      bounds.value = constrainPanelBounds(
        { ...drag.origin, x: drag.origin.x + dx, y: drag.origin.y + dy },
        area,
      );
    }
  }

  /** 捕获、失焦及卸载均清理全局监听，避免隐藏窗口继续响应鼠标。 */
  function stop(): void {
    const previous = drag;
    drag = undefined;
    interacting.value = false;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    window.removeEventListener("blur", stop);
    if (previous?.handle.hasPointerCapture?.(previous.pointerId))
      previous.handle.releasePointerCapture(previous.pointerId);
  }

  /** 其他触点不能结束主指针的操作。 */
  function finish(event: PointerEvent): void {
    if (drag?.pointerId === event.pointerId) stop();
  }

  /** 由标题或边角热区启动，忽略右键和非主指针。 */
  function start(event: PointerEvent, edge?: PanelResizeEdge): void {
    if (
      event.button !== 0 ||
      event.isPrimary === false ||
      !(event.currentTarget instanceof HTMLElement) ||
      !canvas()
    )
      return;
    stop();
    updateBounds();
    if (!bounds.value) return;
    event.preventDefault();
    event.stopPropagation();
    drag = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      origin: { ...bounds.value },
      handle: event.currentTarget,
      edge,
    };
    interacting.value = true;
    drag.handle.setPointerCapture?.(event.pointerId);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", stop);
  }

  // Teleport完成后读取真实画布，停靠时保留几何但结束拖动及观察。
  watch(
    [canvas, element],
    () => {
      stop();
      observer?.disconnect();
      const area = canvas();
      if (!area || !element.value) return;
      updateBounds();
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(updateBounds);
        observer.observe(area);
      }
    },
    { flush: "post" },
  );
  onBeforeUnmount(() => {
    stop();
    observer?.disconnect();
  });

  const style = computed<CSSProperties | undefined>(() =>
    bounds.value
      ? {
          left: `${bounds.value.x}px`,
          top: `${bounds.value.y}px`,
          right: "auto",
          width: `${bounds.value.width}px`,
          height: `${bounds.value.height}px`,
        }
      : undefined,
  );
  return { style, interacting, start, stop };
}
