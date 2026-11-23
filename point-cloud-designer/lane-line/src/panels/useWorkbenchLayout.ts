import { computed, onBeforeUnmount, ref, watch, type CSSProperties } from "vue";

/** 三端共用320px默认内容宽度，画布适配剩余空间，后续仅手动调宽。 */
export function useWorkbenchLayout(
  stage: () => HTMLElement | undefined,
  canvas: () => HTMLElement | undefined,
  panelOpen: () => boolean = () => true,
) {
  const panelWidth = ref(370);
  const manualWidth = ref(320);
  const resizing = ref(false);
  let drag:
    | { pointerId: number; clientX: number; width: number; handle: HTMLElement }
    | undefined;

  /** 只计入内容、图标栏及边框，不读取容器或画布宽高。 */
  function updateLayout(): void {
    const container = stage();
    if (!container) return;
    const style = getComputedStyle(container);
    const railWidth =
      Number.parseFloat(style.getPropertyValue("--iaw-function-rail-width")) ||
      48;
    panelWidth.value = manualWidth.value + railWidth + 2;
  }

  /** 左边缘位移反向应用到内容宽度；手动尺寸不受后续自动测量覆盖。 */
  function resize(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    manualWidth.value = Math.min(
      400,
      Math.max(200, drag.width + drag.clientX - event.clientX),
    );
    updateLayout();
  }

  /** 清理捕获和全局事件，关闭面板、失焦及卸载也能结束拖动。 */
  function stopResize(): void {
    const previous = drag;
    drag = undefined;
    resizing.value = false;
    window.removeEventListener("pointermove", resize);
    window.removeEventListener("pointerup", finishResize);
    window.removeEventListener("pointercancel", finishResize);
    window.removeEventListener("blur", stopResize);
    previous?.handle.removeEventListener("lostpointercapture", finishResize);
    if (previous?.handle.hasPointerCapture(previous.pointerId))
      previous.handle.releasePointerCapture(previous.pointerId);
  }

  /** 其他指针的释放不打断当前调宽。 */
  function finishResize(event: PointerEvent): void {
    if (drag?.pointerId === event.pointerId) stopResize();
  }

  /** 仅展开面板的主指针左键可启动，不拦截右键或其他工具交互。 */
  function startResize(event: PointerEvent): void {
    if (
      !panelOpen() ||
      event.button !== 0 ||
      event.isPrimary === false ||
      !(event.target instanceof HTMLElement) ||
      !stage()
    )
      return;
    stopResize();
    updateLayout();
    event.preventDefault();
    const railWidth =
      Number.parseFloat(
        getComputedStyle(stage()!).getPropertyValue(
          "--iaw-function-rail-width",
        ),
      ) || 48;
    drag = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      width: panelWidth.value - railWidth - 2,
      handle: event.target,
    };
    resizing.value = true;
    drag.handle.setPointerCapture(event.pointerId);
    drag.handle.addEventListener("lostpointercapture", finishResize);
    window.addEventListener("pointermove", resize);
    window.addEventListener("pointerup", finishResize);
    window.addEventListener("pointercancel", finishResize);
    window.addEventListener("blur", stopResize);
  }

  // 收起时热区会卸载，及时结束窗口级拖动监听。
  watch(panelOpen, (open) => {
    if (!open) stopResize();
  });

  // 宿主就绪或替换时同步图标栏规格，窗口和时间轴不再触发尺寸计算。
  watch([stage, canvas], updateLayout, { flush: "post", immediate: true });

  onBeforeUnmount(() => {
    stopResize();
  });

  const style = computed<CSSProperties>(() => ({
    "--iaw-result-panel-width": `${panelWidth.value}px`,
    "--iaw-panel-width-transition": resizing.value ? "none" : undefined,
    userSelect: resizing.value ? "none" : undefined,
  }));
  return { style, startResize };
}
