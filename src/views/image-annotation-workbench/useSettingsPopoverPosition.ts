import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type Ref,
} from "vue";

/** 三端统一使用视口坐标，Popover只负责显隐与外部点击，不再决定几何位置。 */
export function getSettingsPopoverPosition(
  workspace: Pick<DOMRect, "left" | "bottom" | "height">,
  anchor: Pick<DOMRect, "top" | "height">,
  toolbarRight: number,
  viewportHeight: number,
  heightRatio = 1,
) {
  const height = Math.max(0, workspace.height * heightRatio);
  return {
    left: workspace.left,
    bottom: Math.max(0, viewportHeight - workspace.bottom),
    height,
    arrowBottom: Math.min(
      Math.max(12, height - 12),
      Math.max(12, workspace.bottom - anchor.top - anchor.height / 2),
    ),
    arrowWidth: Math.max(1, workspace.left - toolbarRight),
  };
}

/** 共享定位只读布局，不改变面板尺寸偏好、工具选择或标注状态。 */
export function useSettingsPopoverPosition(
  trigger: Ref<HTMLElement | undefined>,
  workspace: () => Element | null | undefined,
  toolbar: () => Element | null | undefined,
  heightRatio = 1,
) {
  const position = ref<ReturnType<typeof getSettingsPopoverPosition>>();
  let observer: ResizeObserver | undefined;

  /** 同时计算水平、底部及箭头锚点，避免两套坐标与默认padding叠加。 */
  function update(): void {
    const area = workspace()?.getBoundingClientRect();
    const button = trigger.value?.getBoundingClientRect();
    if (!area || !button || area.height <= 0) return;
    position.value = getSettingsPopoverPosition(
      area,
      button,
      toolbar()?.getBoundingClientRect().right ?? button.right,
      window.innerHeight,
      heightRatio,
    );
  }

  // 组件挂载后按钮与工作区才齐备；替换节点后重新绑定观察器。
  watch(
    [trigger, workspace, toolbar],
    () => {
      observer?.disconnect();
      update();
      if (typeof ResizeObserver === "undefined") return;
      observer = new ResizeObserver(update);
      for (const element of [trigger.value, workspace(), toolbar()])
        if (element) observer.observe(element);
    },
    { flush: "post" },
  );

  onMounted(() => {
    window.addEventListener("resize", update);
    document.addEventListener("scroll", update, true);
    document.addEventListener("fullscreenchange", update);
  });
  onBeforeUnmount(() => {
    observer?.disconnect();
    window.removeEventListener("resize", update);
    document.removeEventListener("scroll", update, true);
    document.removeEventListener("fullscreenchange", update);
  });

  const style = computed(() =>
    position.value
      ? {
          "--wsp-left": `${position.value.left}px`,
          "--wsp-bottom": `${position.value.bottom}px`,
          "--wsp-height": `${position.value.height}px`,
          "--wsp-arrow-bottom": `${position.value.arrowBottom}px`,
          "--wsp-arrow-width": `${position.value.arrowWidth}px`,
        }
      : {},
  );
  return { style, update };
}
