import { computed, ref, watch } from "vue";

export type FunctionPanelTab =
  | "results"
  | "comments"
  | "validation"
  | "attributes";
export type FunctionPanelMode = "unfixed" | "fixed" | "floating";

/** 各功能保留一个实例，固定与悬窗不受非固定页签切换影响。 */
export function useFunctionPanels(
  showValidation: () => boolean,
  showAttributes: () => boolean = () => false,
) {
  const activeTab = ref<FunctionPanelTab | null>("results");
  const unfixedOpen = ref(true);
  const modes = ref<Record<FunctionPanelTab, FunctionPanelMode>>({
    results: "unfixed",
    comments: "unfixed",
    validation: "unfixed",
    attributes: "floating",
  });
  const fixedOrder = ref<FunctionPanelTab[]>([]);
  // 属性默认悬窗但不随工作台初始化弹出，仍由创建或显式编辑打开。
  const closed = ref<FunctionPanelTab[]>(["attributes"]);
  const frontTab = ref<FunctionPanelTab>();
  const tabs = computed<FunctionPanelTab[]>(() => [
    "results",
    "comments",
    ...(showValidation() ? ["validation" as const] : []),
    ...(showAttributes() ? ["attributes" as const] : []),
  ]);
  const railTabs = computed(() =>
    tabs.value.filter(
      (tab) => modes.value[tab] === "unfixed" || closed.value.includes(tab),
    ),
  );
  const unfixedActiveTab = computed(() =>
    unfixedOpen.value &&
    activeTab.value &&
    modes.value[activeTab.value] === "unfixed"
      ? activeTab.value
      : null,
  );
  const panels = computed(() => {
    const unfixed =
      unfixedOpen.value &&
      activeTab.value &&
      modes.value[activeTab.value] === "unfixed"
        ? [activeTab.value]
        : [];
    return [
      ...unfixed,
      ...fixedOrder.value,
      ...tabs.value.filter((tab) => modes.value[tab] === "floating"),
    ]
      .filter((tab) => tabs.value.includes(tab) && !closed.value.includes(tab))
      .map((tab) => ({ tab, mode: modes.value[tab] }));
  });
  const dockedOpen = computed(() =>
    panels.value.some((panel) => panel.mode !== "floating"),
  );

  /** 当前页签离开非固定区域时，选取仍可停靠的第一个功能。 */
  function selectFallback(): void {
    activeTab.value =
      tabs.value.find(
        (tab) =>
          tab !== "attributes" &&
          modes.value[tab] === "unfixed" &&
          !closed.value.includes(tab),
      ) ?? null;
    unfixedOpen.value = activeTab.value !== null;
  }

  /** 悬窗入口只置顶原窗口，不抢占正在展示的非固定功能。 */
  function open(tab: FunctionPanelTab): void {
    closed.value = closed.value.filter((item) => item !== tab);
    frontTab.value = tab;
    if (modes.value[tab] !== "unfixed") return;
    activeTab.value = tab;
    unfixedOpen.value = true;
  }

  /** 常规命令始终激活目标，其余形态按固定顺序迁移，保留窗口状态。 */
  function setMode(tab: FunctionPanelTab, mode: FunctionPanelMode): void {
    if (modes.value[tab] === mode) {
      // 常规面板可能被其他页签覆盖或关闭，重复选择也必须重新显示。
      if (mode === "unfixed") open(tab);
      return;
    }
    closed.value = closed.value.filter((item) => item !== tab);
    modes.value = { ...modes.value, [tab]: mode };
    fixedOrder.value = fixedOrder.value.filter((item) => item !== tab);
    if (mode === "fixed") fixedOrder.value = [...fixedOrder.value, tab];
    if (mode === "unfixed") open(tab);
    else if (activeTab.value === tab) selectFallback();
    frontTab.value = tab;
  }

  /** 单个窗口关闭不影响固定区、其他悬窗或对象选择。 */
  function close(tab: FunctionPanelTab): void {
    if (!closed.value.includes(tab)) closed.value = [...closed.value, tab];
    if (modes.value[tab] === "unfixed" && activeTab.value === tab) {
      unfixedOpen.value = false;
      activeTab.value = null;
    }
  }

  // 异常入口被宿主关闭时，不能残留不可访问的活动页签。
  watch(tabs, () => {
    if (activeTab.value && !tabs.value.includes(activeTab.value))
      selectFallback();
  });
  return {
    activeTab,
    unfixedActiveTab,
    panels,
    railTabs,
    dockedOpen,
    frontTab,
    open,
    close,
    setMode,
  };
}
