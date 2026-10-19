import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import { message } from "ant-design-vue";
import text from "@/locales/messages/salt";
import {
  emptyFilters,
  samples,
  snapshots,
  sampleById,
  type Dimension,
} from "./model";
import { facets, isCovered, matches, sortSamples } from "./selectors";
/** 页面唯一状态源；所有面板从此读取派生数据，不维护第二套筛选或轮次。 */
export function useVisualization() {
  const filters = reactive(emptyFilters());
  const round = ref(0),
    targetRound = ref(0),
    transitioning = ref(false),
    playing = ref(false),
    stopped = ref(false),
    completed = ref(false),
    autoplayEnabled = ref(true),
    speed = ref(1);
  const reduced = ref(false),
    samplePanelOpen = ref(false),
    chartPanelOpen = ref(false);
  const circles = ref(true),
    contours = ref(true),
    labels = ref(true);
  const activeId = ref<string | null>(null),
    page = ref(1),
    view = ref<"table" | "cards">("table");
  const sortField = ref<"id" | "frameCount">("id"),
    descending = ref(false);
  const snapshot = computed(() => snapshots[round.value]!);
  const filtered = computed(() => samples.filter((s) => matches(s, filters)));
  const ordered = computed(() =>
    sortSamples(filtered.value, sortField.value, descending.value),
  );
  const pageRows = computed(() =>
    ordered.value.slice((page.value - 1) * 20, page.value * 20),
  );
  const facetData = computed(() => facets(samples, filters));
  const active = computed(() =>
    activeId.value ? sampleById.get(activeId.value) : undefined,
  );
  const covered = computed(
    () =>
      new Set(
        samples
          .filter((s) => isCovered(s, snapshot.value.coverageCircles))
          .map((s) => s.id),
      ),
  );
  const stats = computed(() => {
    const ids = new Set(filtered.value.map((s) => s.id));
    if (stopped.value)
      return {
        count: ids.size,
        added: 0,
        annotated: 0,
        coverage: "0%",
        covered: 0,
      };
    const count = filtered.value.filter((s) => covered.value.has(s.id)).length;
    return {
      count: ids.size,
      added: snapshot.value.newlySelectedIds.filter((id) => ids.has(id)).length,
      annotated: snapshot.value.annotatedIds.filter((id) => ids.has(id)).length,
      coverage: ids.size ? `${((count / ids.size) * 100).toFixed(1)}%` : "—",
      covered: count,
    };
  });
  const filterCount = computed(
    () => Object.values(filters).filter((values) => values.length).length,
  );
  let timer: ReturnType<typeof setTimeout> | undefined,
    transitionTimer: ReturnType<typeof setTimeout> | undefined;
  /** 暂停仅取消下一轮调度，当前已发起的过渡仍提交目标快照。 */
  function pause() {
    autoplayEnabled.value = false;
    playing.value = false;
    clearTimeout(timer);
  }
  /** 整数轮跳转可打断旧过渡；最终计数只在新过渡完成时提交。 */
  function goTo(value: number, automatic = false) {
    completed.value = false;
    clearTimeout(transitionTimer);
    targetRound.value = Math.max(
      0,
      Math.min(snapshots.length - 1, Math.round(value)),
    );
    transitioning.value = targetRound.value !== round.value;
    transitionTimer = setTimeout(
      () => {
        round.value = targetRound.value;
        transitioning.value = false;
      },
      reduced.value ? 0 : 720,
    );
    if (!automatic) startAuto();
  }
  /** 自动循环轮次，每轮停留时长受速度控制。 */
  function schedule() {
    clearTimeout(timer);
    if (!playing.value) return;
    timer = setTimeout(
      () => {
        if (targetRound.value === snapshots.length - 1) {
          completed.value = true;
          pause();
          return;
        }
        goTo(targetRound.value + 1, true);
        schedule();
      },
      targetRound.value === snapshots.length - 1
        ? 4000 + (transitioning.value && !reduced.value ? 720 : 0)
        : 6000 / speed.value,
    );
  }
  function startAuto() {
    playing.value =
      autoplayEnabled.value && !document.hidden && !completed.value;
    schedule();
  }
  function play() {
    if (completed.value) goTo(0, true);
    stopped.value = false;
    autoplayEnabled.value = true;
    startAuto();
  }
  function stop() {
    stopped.value = true;
    pause();
    clearTimeout(transitionTimer);
    completed.value = false;
    transitioning.value = false;
    round.value = 0;
    targetRound.value = 0;
  }
  /** 同维多选切换，共用于浮层和分面条形图。 */
  function toggleFilter(key: Dimension, value: string) {
    const started = performance.now();
    startAuto();
    filters[key] = filters[key].includes(value)
      ? filters[key].filter((v) => v !== value)
      : [...filters[key], value];
    // 开发自检记录包含computed及DOM提交；观测属性不出现在产品界面。
    if (import.meta.env.DEV)
      void nextTick(() => {
        const canvas = document.querySelector<HTMLCanvasElement>(
          ".salt-canvas canvas",
        );
        if (canvas)
          canvas.dataset.filterMs = (performance.now() - started).toFixed(2);
      });
  }
  /** 清空仅影响筛选，不重置轮次和图层。 */
  function clearFilters(key?: Dimension) {
    startAuto();
    if (key) filters[key] = [];
    else Object.assign(filters, emptyFilters());
  }
  /** 用排序结果中的稳定ID定位分页，点选不改变业务快照。 */
  function select(id: string | null) {
    startAuto();
    activeId.value = id;
    if (id) {
      const index = ordered.value.findIndex((s) => s.id === id);
      if (index >= 0) page.value = Math.floor(index / 20) + 1;
    }
  }
  watch(filtered, (rows) => {
    page.value = 1;
    if (activeId.value && !rows.some((s) => s.id === activeId.value)) {
      activeId.value = null;
      message.info(text.excluded);
    }
  });
  watch([sortField, descending], () => {
    page.value = 1;
  });
  watch(speed, schedule);
  /** 后台暂停，恢复前台重新计时，不补偿跳轮。 */
  function visibility() {
    startAuto();
  }
  /** Esc关闭查看浮窗与详情。 */
  function keyboard(event: KeyboardEvent) {
    if (event.key === "Escape") activeId.value = null;
  }
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  /** 尊重系统偏好，也允许用户主动减少动画。 */
  function syncMotion() {
    reduced.value = motion.matches;
  }
  onMounted(() => {
    syncMotion();
    startAuto();
    motion.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("keydown", keyboard);
  });
  onBeforeUnmount(() => {
    pause();
    clearTimeout(transitionTimer);
    motion.removeEventListener("change", syncMotion);
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("keydown", keyboard);
  });
  return {
    filters,
    round,
    targetRound,
    transitioning,
    playing,
    stopped,
    completed,
    speed,
    reduced,
    samplePanelOpen,
    chartPanelOpen,
    circles,
    contours,
    labels,
    activeId,
    page,
    view,
    sortField,
    descending,
    snapshot,
    filtered,
    ordered,
    pageRows,
    facetData,
    active,
    covered,
    stats,
    filterCount,
    pause,
    play,
    stop,
    goTo,
    toggleFilter,
    clearFilters,
    select,
  };
}
export type Visualization = ReturnType<typeof useVisualization>;
