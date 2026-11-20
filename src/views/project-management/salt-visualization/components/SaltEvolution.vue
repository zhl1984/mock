<script setup lang="ts">
import StatisticValue from "@/components/StatisticValue.vue";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CloseOutlined,
  PauseOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  AimOutlined,
  MinusCircleOutlined,
} from "@ant-design/icons-vue";
import type { SaltVisualization } from "@/api/salt-visualization";
import SaltEmbeddingPlot from "./SaltEmbeddingPlot.vue";

/**
 * 同一轮次状态驱动数字、投影与时间轴，防止三个区域各自计时产生错位。
 * props.data 是只读的快照集合，播放只改变索引，不向外修改样本。
 * compact 隐藏大指标并循环演示；工作台保留末轮供分析。
 */
const props = defineProps<{ data: SaltVisualization; compact?: boolean }>();
const { t } = useI18n();
const activeIndex = ref(0);
// 遵循系统减少动态效果设置，但保留用户主动播放的能力。
const playing = ref(
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
);
const plot = ref<InstanceType<typeof SaltEmbeddingPlot>>();
const section = ref<HTMLElement>();
let visible = true;
// 可见性只约束自动播放，用户仍可以主动查看任意历史快照。
let visibilityObserver: IntersectionObserver | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
const round = computed(() => props.data.rounds[activeIndex.value]);
const previousCount = computed(
  () => props.data.rounds[activeIndex.value - 1]?.annotations.length ?? 0,
);
/**
 * 覆盖率始终以全部点为分母，缩放和当前可见区域不改变其口径。
 * 这里只做百分比格式化；圆域并集计数由 API 快照统一提供。
 */
const coverage = computed(() =>
  props.data.points.length
    ? (
        ((round.value?.coveredCount ?? 0) / props.data.points.length) *
        100
      ).toFixed(1)
    : "0.0",
);
const roundTitle = computed(() =>
  activeIndex.value === 0
    ? t("projectManagement.saltVisualization.initialRound")
    : t("projectManagement.saltVisualization.roundTitle", {
        round: round.value?.roundNo,
        count: (round.value?.annotations.length ?? 0) - previousCount.value,
      }),
);
// 初始轮没有“新增相较历史”的语义，单独显示初始标注数量。
/** 展示字段集中计算，模板不参与累计数和播放状态的转换。 */
const sampleSummary = computed(() =>
  activeIndex.value
    ? t("projectManagement.saltVisualization.newAndHistory", {
        count: (round.value?.annotations.length ?? 0) - previousCount.value,
        history: previousCount.value,
      })
    : t("projectManagement.saltVisualization.initialCount", {
        count: round.value?.annotations.length ?? 0,
      }),
);
const playbackLabel = computed(() =>
  t(
    playing.value
      ? "projectManagement.saltVisualization.pause"
      : "projectManagement.saltVisualization.play",
  ),
);
const categories = ["A", "B", "C"].map((category, index) => ({
  category,
  className: `se-category--${index}`,
  label: t("projectManagement.saltVisualization.category", { category }),
}));
/**
 * 时间轴用 aria-current 标记唯一当前轮次，历史和未来只控制视觉状态。
 * 类名转换集中于 script，模板保持声明式绑定。
 */
const steps = computed(() =>
  props.data.rounds.map((item, index) => ({
    ...item,
    className: index <= activeIndex.value ? "se-step--reached" : "",
    current: index === activeIndex.value ? ("step" as const) : undefined,
  })),
);

/**
 * 每三秒切换快照；离屏暂停，预览循环播放，工作台末轮停住便于检查。
 * 跳过后台 tick 而不补播，切回页面时不会一次跨过多个轮次。
 * 不从计时器推导新的学习结果，只回放已经取得的快照。
 */
function advanceRound() {
  if (!playing.value || document.hidden || !visible) return;
  if (activeIndex.value >= props.data.rounds.length - 1) {
    if (props.compact) activeIndex.value = 0;
    else playing.value = false;
    return;
  }
  activeIndex.value += 1;
  if (!props.compact && activeIndex.value === props.data.rounds.length - 1)
    playing.value = false;
}

/**
 * 从末轮播放时回到初始快照，其他情况下只切换播放状态。
 * 暂停保留轮次和图表缩放，便于用户对当前圆域进行检查。
 */
function handleTogglePlayback() {
  if (!playing.value && activeIndex.value === props.data.rounds.length - 1)
    activeIndex.value = 0;
  playing.value = !playing.value;
}

/**
 * 选轮视为用户检查历史快照，暂停自动前进。
 * index 来自当前快照列表的按钮，不接受外部未校验索引。
 */
function handleSelectRound(index: number) {
  activeIndex.value = index;
  playing.value = false;
}

/**
 * 重播从 R0 开始并恢复播放，投影坐标不重新生成。
 * 这是展示控制，不会向服务端发起重新训练请求。
 */
function handleReplay() {
  activeIndex.value = 0;
  playing.value = true;
}

/**
 * 交由图表重置视野，不改变当前轮次和指标。
 * 图表未挂载的空态允许安全调用，不创建额外实例。
 */
function handleResetView() {
  plot.value?.resetView();
}

onMounted(() => {
  // 详情配置很长，预览滚入屏幕前不应已经播完全部轮次。
  if (section.value && typeof IntersectionObserver !== "undefined") {
    visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
    });
    visibilityObserver.observe(section.value);
  }
  timer = setInterval(advanceRound, 3000);
});
onBeforeUnmount(() => {
  // 详情和工作台可反复进入，计时器与观察器必须成对释放。
  clearInterval(timer);
  visibilityObserver?.disconnect();
});
</script>

<template>
  <section
    v-if="round"
    ref="section"
    class="salt-evolution flex-column gap-16"
    :class="{ 'se-compact': compact }"
  >
    <!-- 完整工作台保留 GIF 的三个核心指标；紧凑预览避免重复占用详情高度。 -->
    <div v-if="!compact" class="se-metrics">
      <div class="se-metric pd-16">
        <p class="se-muted statistic-card-title font-xs">
          {{ t("projectManagement.saltVisualization.totalLabeled") }}
        </p>
        <strong><StatisticValue :value="round.annotations.length" /></strong>
        <p class="se-muted font-sm">
          {{ sampleSummary }}
        </p>
      </div>
      <div class="se-metric pd-16">
        <p class="se-muted statistic-card-title font-xs">
          {{ t("projectManagement.saltVisualization.coverage") }}
        </p>
        <strong><StatisticValue :value="coverage" unit="%" /></strong>
        <p class="se-muted font-sm">
          {{
            t("projectManagement.saltVisualization.coveredOfTotal", {
              count: round.coveredCount,
              total: data.points.length,
            })
          }}
        </p>
      </div>
      <div class="se-metric pd-16">
        <p class="se-muted statistic-card-title font-xs">
          {{ t("projectManagement.saltVisualization.radiusChange") }}
        </p>
        <!-- 箭头统计的是历史点半径变化数量，不是当前轮新增样本数。 -->
        <strong v-if="activeIndex" class="flex items-center gap-20"
          ><span
            ><ArrowUpOutlined />
            <StatisticValue :value="round.expandedCount" /></span
          ><span
            ><ArrowDownOutlined />
            <StatisticValue :value="round.contractedCount" /></span
        ></strong>
        <strong v-else
          ><StatisticValue
            :value="t('projectManagement.saltVisualization.initialState')"
        /></strong>
        <p class="se-muted font-sm">
          {{ t("projectManagement.saltVisualization.radiusHint") }}
        </p>
      </div>
    </div>

    <!-- 播放操作与轮次标题同排；窄屏自动换行，不隐藏主要操作。 -->
    <div class="flex-between flex-wrap gap-12">
      <h3 class="font-md">{{ roundTitle }}</h3>
      <div class="flex items-center gap-8">
        <span v-if="!compact" class="se-muted font-sm se-projection-hint">{{
          t("projectManagement.saltVisualization.fixedProjection")
        }}</span>
        <a-tooltip
          v-if="!compact"
          :title="t('projectManagement.saltVisualization.resetView')"
        >
          <a-button
            type="text"
            :aria-label="t('projectManagement.saltVisualization.resetView')"
            @click="handleResetView"
            ><AimOutlined
          /></a-button>
        </a-tooltip>
        <a-tooltip :title="t('projectManagement.saltVisualization.replay')">
          <a-button
            type="text"
            :aria-label="t('projectManagement.saltVisualization.replay')"
            @click="handleReplay"
            ><ReloadOutlined
          /></a-button>
        </a-tooltip>
        <a-button @click="handleTogglePlayback"
          ><PauseOutlined v-if="playing" /><PlayCircleOutlined v-else />{{
            playbackLabel
          }}</a-button
        >
      </div>
    </div>

    <!-- 图形占据剩余空间，最小高度保护缩小窗口后的可读性。 -->
    <div class="se-plot">
      <SaltEmbeddingPlot
        ref="plot"
        :data="data"
        :round="round"
        :compact="compact"
      />
    </div>
    <!-- 类别颜色与标注状态分组展示，图例不承担筛选以免误改覆盖率含义。 -->
    <div class="se-legend flex items-center flex-wrap gap-24 font-sm">
      <span
        v-for="category in categories"
        :key="category.category"
        class="se-category"
        :class="category.className"
        >{{ category.label }}</span
      >
      <span class="se-history"
        ><CloseOutlined />
        {{ t("projectManagement.saltVisualization.history") }}</span
      >
      <span class="se-new"
        ><CloseOutlined />
        {{ t("projectManagement.saltVisualization.newSamples") }}</span
      >
      <span class="se-muted"
        ><MinusCircleOutlined />
        {{ t("projectManagement.saltVisualization.localCoverage") }}</span
      >
    </div>

    <!-- 原生按钮提供键盘访问，不将可点击时间轴实现成无语义的装饰元素。 -->
    <nav
      class="se-timeline"
      :aria-label="t('projectManagement.saltVisualization.timeline')"
    >
      <button
        v-for="(step, index) in steps"
        :key="step.roundNo"
        type="button"
        class="se-step"
        :class="step.className"
        :aria-current="step.current"
        @click="handleSelectRound(index)"
      >
        <span class="se-step-track"><span class="se-step-dot" /></span>
        <span class="font-sm">{{
          t("projectManagement.saltVisualization.step", {
            round: step.roundNo,
            count: step.annotations.length,
          })
        }}</span>
      </button>
    </nav>
    <!-- 在预览和工作台都保留模拟口径说明，避免截图传播时丢失来源。 -->
    <p class="se-muted font-xs">
      {{ t("projectManagement.saltVisualization.disclaimer") }}
    </p>
  </section>
  <a-empty
    v-else
    :description="t('projectManagement.saltVisualization.empty')"
  />
</template>

<style scoped>
.salt-evolution {
  min-height: 0;
  color: var(--dm-text);
}
.se-metrics {
  /* 三个指标按同等权重对齐，内容长度变化不改变列宽。 */
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.se-metric {
  background: var(--dm-card-bg-1);
  border-radius: 8px;
}
.se-metric strong {
  display: block;
  font-weight: 500;
  margin: 8px 0;
  line-height: 1.2;
}
.se-metric strong.flex {
  display: flex;
}
.se-muted {
  color: var(--dm-text-2);
}
.se-plot {
  /* Canvas 只接受父级尺寸；高度由工作台与紧凑预览分别决定。 */
  flex: 1;
  min-height: 260px;
  background: var(--dm-card-bg-1);
  border: 1px solid var(--dm-card-border-1);
  border-radius: 6px;
  overflow: hidden;
}
.se-legend {
  color: var(--dm-text-2);
}
.se-category::before {
  content: "";
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  margin-right: 8px;
  background: var(--dm-primary);
}
.se-category--0::before {
  background: var(--dm-success);
}
.se-category--2::before {
  background: var(--dm-warning);
}
.se-history {
  color: var(--dm-text-2);
}
.se-new {
  color: var(--dm-error);
}
.se-timeline {
  display: flex;
  padding: 8px 0;
}
.se-step {
  /* 扩大点击区域到整列，避免用户只能命中细小节点。 */
  position: relative;
  flex: 1;
  padding: 0;
  border: 0;
  background: none;
  color: var(--dm-text-2);
  cursor: pointer;
}
.se-step-track {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  margin-bottom: 8px;
}
.se-step-track::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  height: 3px;
  background: var(--dm-border);
}
.se-step:first-child .se-step-track::before {
  /* 轨道从首节点中心开始，末节点采用对称规则。 */
  left: 50%;
}
.se-step:last-child .se-step-track::before {
  right: 50%;
}
.se-step-dot {
  position: relative;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--dm-border);
}
.se-step--reached .se-step-dot,
.se-step--reached .se-step-track::before {
  background: var(--dm-primary);
}
.se-step[aria-current="step"] .se-step-dot {
  outline: 4px solid var(--dm-primary-bg);
}
.se-step[aria-current="step"] {
  color: var(--dm-primary);
  font-weight: 600;
}
.se-step:focus-visible {
  /* 键盘焦点独立于当前轮次，避免两种状态混淆。 */
  outline: 2px solid var(--dm-primary);
  outline-offset: 4px;
  border-radius: 4px;
}
.se-compact .se-plot {
  flex: none;
  height: 260px;
}
.se-compact .se-timeline {
  padding: 0;
}
@media (width <= 640px) {
  /* 手机使用纵向指标，保持数值与说明完整而不是挤成三列。 */
  .se-metrics {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .se-metric {
    padding: 12px;
  }
  .se-projection-hint {
    display: none;
  }
  .se-plot {
    flex: none;
    height: 300px;
  }
  .se-legend {
    gap: 12px;
  }
}
</style>
