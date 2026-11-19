import { computed, onBeforeUnmount, ref, watch, type CSSProperties } from "vue";

/** 内容区保持200～400px；返回包含图标栏及两侧1px边框的卡片总宽度。 */
export function getResultPanelWidth(
  availableWidth: number,
  canvasHeight: number,
  gap: number,
  functionRailWidth = 48,
): number {
  // 图标栏和边框不挤占内容面板的最小宽度，也须从画布可用宽度中扣除。
  const frameWidth = functionRailWidth + 2;
  const contentWidth = Math.min(
    400,
    Math.max(200, availableWidth - gap - frameWidth - (canvasHeight * 16) / 9),
  );
  return contentWidth + frameWidth;
}

/** 依据真实画布高度适配面板，时间轴及宿主尺寸变化均重新测量。 */
export function useWorkbenchLayout(
  stage: () => HTMLElement | undefined,
  canvas: () => HTMLElement | undefined,
) {
  const panelWidth = ref(358);
  let observer: ResizeObserver | undefined;
  let animationFrame: number | undefined;

  /** 不使用画布宽度反馈计算，避免面板调整反过来驱动比例振荡。 */
  function updateLayout(): void {
    const container = stage();
    const canvasElement = canvas();
    if (!container || !canvasElement) return;
    const width = container.getBoundingClientRect().width;
    const height = canvasElement.getBoundingClientRect().height;
    // 隐藏或尚未布局时保留上次有效宽度，重新显示后由观察器恢复。
    if (width <= 0 || height <= 0) return;
    const style = getComputedStyle(container);
    const gap = Number.parseFloat(style.rowGap) || 12;
    const railWidth =
      Number.parseFloat(style.getPropertyValue("--iaw-function-rail-width")) ||
      48;
    panelWidth.value = getResultPanelWidth(width, height, gap, railWidth);
  }

  /** 将样式写入移到下一帧，避免ResizeObserver同轮读写触发循环警告。 */
  function scheduleLayout(): void {
    if (animationFrame !== undefined) return;
    animationFrame = requestAnimationFrame(() => {
      animationFrame = undefined;
      updateLayout();
    });
  }

  watch(
    [stage, canvas],
    () => {
      observer?.disconnect();
      const container = stage();
      const canvasElement = canvas();
      if (!container || !canvasElement) return;
      // 同时观察容器宽度和画布高度，兼容时间轴开关及全屏切换。
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(scheduleLayout);
        observer.observe(container);
        observer.observe(canvasElement);
      }
      updateLayout();
    },
    { flush: "post", immediate: true },
  );

  onBeforeUnmount(() => {
    observer?.disconnect();
    if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);
  });

  const style = computed<CSSProperties>(() => ({
    "--iaw-result-panel-width": `${panelWidth.value}px`,
  }));
  return { style };
}
