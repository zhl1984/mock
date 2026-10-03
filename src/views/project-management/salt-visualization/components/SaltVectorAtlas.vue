<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption, ScatterSeriesOption } from "echarts";
import {
  ArrowLeftOutlined,
  BgColorsOutlined,
  BulbOutlined,
  CloseOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  FullscreenOutlined,
  PlusOutlined,
  RadarChartOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined,
} from "@ant-design/icons-vue";
import type { SaltVisualization } from "@/api/salt-visualization";
import { useEcharts } from "@/components/Charts/useEcharts";

const props = defineProps<{
  data: SaltVisualization;
  projectName: string;
}>();
const emit = defineEmits<{ back: [] }>();
const { t } = useI18n();
const activeCategoryIds = ref(
  new Set(props.data.categories.map((category) => category.id)),
);

const visibleCount = computed(
  () =>
    props.data.points.filter((point) =>
      activeCategoryIds.value.has(point.category),
    ).length,
);

const option = computed<EChartsOption>(() => ({
  animation: true,
  animationDuration: 480,
  backgroundColor: "transparent",
  grid: { left: 12, right: 12, top: 12, bottom: 12 },
  xAxis: { type: "value", min: 0, max: 100, show: false },
  yAxis: { type: "value", min: 0, max: 100, show: false },
  dataZoom: [
    {
      id: "vector-x",
      type: "inside",
      xAxisIndex: 0,
      filterMode: "none",
      zoomOnMouseWheel: true,
      moveOnMouseMove: true,
    },
    {
      id: "vector-y",
      type: "inside",
      yAxisIndex: 0,
      filterMode: "none",
      zoomOnMouseWheel: true,
      moveOnMouseMove: true,
    },
  ],
  tooltip: {
    trigger: "item",
    renderMode: "richText",
    backgroundColor: "rgba(18, 28, 44, 0.96)",
    borderColor: "#35435a",
    textStyle: { color: "#eef4ff", fontSize: 12 },
    formatter: (params) => {
      const item = Array.isArray(params) ? params[0] : params;
      if (!item || !Array.isArray(item.value)) return "";
      const point = props.data.points[Number(item.value[2])];
      if (!point) return "";
      return [
        point.sampleName,
        String(item.seriesName ?? ""),
        t("projectManagement.saltVisualization.sampleSlice", {
          slice: point.sliceNo,
        }),
        t("projectManagement.saltVisualization.confidence", {
          confidence: `${(point.confidence * 100).toFixed(1)}%`,
        }),
      ].join("\n");
    },
  },
  series: props.data.categories.map((category) => {
    const series: ScatterSeriesOption = {
      id: String(category.id),
      name: category.name,
      type: "scatter",
      symbolSize: 3.4,
      silent: !activeCategoryIds.value.has(category.id),
      itemStyle: { color: category.color, opacity: 0.76 },
      emphasis: {
        scale: 2.4,
        itemStyle: { opacity: 1, borderColor: "#ffffff", borderWidth: 0.6 },
      },
      markPoint: activeCategoryIds.value.has(category.id)
        ? {
            silent: true,
            symbolSize: 1,
            data: [{ coord: category.center, value: category.name }],
            label: {
              show: true,
              formatter: category.name,
              color: "#c8d2e1",
              fontSize: 12,
              backgroundColor: "rgba(0, 0, 0, 0.58)",
              borderRadius: 3,
              padding: [3, 6],
            },
          }
        : undefined,
      data: activeCategoryIds.value.has(category.id)
        ? props.data.points
            .filter((point) => point.category === category.id)
            .map((point) => [point.x, point.y, point.id])
        : [],
    };
    return series;
  }),
}));

const { containerRef, getInstance } = useEcharts(option.value);
watch(option, (value) =>
  getInstance()?.setOption(value, { replaceMerge: ["series"] }),
);

function toggleCategory(categoryId: number) {
  const next = new Set(activeCategoryIds.value);
  if (next.has(categoryId)) next.delete(categoryId);
  else next.add(categoryId);
  activeCategoryIds.value = next;
}

function resetView() {
  getInstance()?.dispatchAction({ type: "dataZoom", start: 0, end: 100 });
}

function enterFullscreen() {
  void document.documentElement.requestFullscreen?.();
}
</script>

<template>
  <section
    class="vector-atlas"
    style="font-size: 14px; line-height: 1.5"
    data-screen-label="SALT 向量可视化"
  >
    <header class="va-topbar">
      <span class="va-brand" aria-hidden="true"
        ><DeploymentUnitOutlined
      /></span>
      <button
        class="va-icon-button"
        type="button"
        aria-label="返回学习记录"
        @click="emit('back')"
      >
        <ArrowLeftOutlined />
      </button>
      <button
        class="va-icon-button va-disabled"
        type="button"
        aria-label="前进"
        disabled
      >
        <ArrowLeftOutlined class="va-forward-icon" />
      </button>
      <div class="va-project-pill">
        <DatabaseOutlined />
        <span>{{ projectName }}</span>
      </div>
      <button class="va-icon-button" type="button" aria-label="新建视图">
        <PlusOutlined />
      </button>
      <div class="va-topbar-spacer" />
      <span class="va-mock-badge">{{
        t("projectManagement.saltVisualization.mockData")
      }}</span>
      <span class="va-total">
        {{
          t("projectManagement.saltVisualization.pointCount", {
            visible: visibleCount.toLocaleString(),
            total: data.points.length.toLocaleString(),
          })
        }}
      </span>
      <button class="va-icon-button" type="button" aria-label="清除筛选">
        <CloseOutlined />
      </button>
      <button
        class="va-icon-button"
        type="button"
        aria-label="全屏"
        @click="enterFullscreen"
      >
        <FullscreenOutlined />
      </button>
    </header>

    <aside class="va-rail" aria-label="向量可视化工具">
      <button class="va-rail-button" type="button" title="搜索向量">
        <SearchOutlined />
      </button>
      <button class="va-rail-button is-active" type="button" title="向量视图">
        <RadarChartOutlined />
      </button>
      <button class="va-rail-button" type="button" title="数据样本">
        <DatabaseOutlined />
      </button>
      <div class="va-rail-spacer" />
      <button class="va-rail-button" type="button" title="亮度">
        <BulbOutlined />
      </button>
      <button class="va-rail-button" type="button" title="设置">
        <SettingOutlined />
      </button>
    </aside>

    <div class="va-stage">
      <div class="va-color-control">
        <span>{{ t("projectManagement.saltVisualization.colorBy") }}</span>
        <label class="va-select-wrap">
          <BgColorsOutlined />
          <select
            :aria-label="t('projectManagement.saltVisualization.colorBy')"
          >
            <option>
              {{ t("projectManagement.saltVisualization.imageType") }}
            </option>
          </select>
        </label>
        <button
          class="va-icon-button va-control-button"
          type="button"
          aria-label="着色设置"
        >
          <SettingOutlined />
        </button>
      </div>

      <div
        ref="containerRef"
        class="va-chart"
        role="img"
        :aria-label="t('projectManagement.saltVisualization.vectorCanvas')"
      />

      <div class="va-legend" aria-label="影像类型图例">
        <button
          v-for="category in data.categories"
          :key="category.id"
          type="button"
          class="va-legend-item"
          :class="{ 'is-muted': !activeCategoryIds.has(category.id) }"
          :aria-label="
            t(
              activeCategoryIds.has(category.id)
                ? 'projectManagement.saltVisualization.hideCategory'
                : 'projectManagement.saltVisualization.showCategory',
              { name: category.name },
            )
          "
          @click="toggleCategory(category.id)"
        >
          <span
            class="va-legend-dot"
            :style="{ backgroundColor: category.color }"
          />
          <span>{{ category.name }}</span>
          <span>{{ category.count.toLocaleString() }}</span>
        </button>
      </div>

      <div class="va-footer-tools">
        <button
          type="button"
          class="va-reset"
          aria-label="恢复视图"
          @click="resetView"
        >
          <ReloadOutlined />
        </button>
        <span>1.0x</span>
        <span class="va-scale" aria-hidden="true" />
        <span>{{ data.points.length.toLocaleString() }} points</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.vector-atlas {
  --va-chrome: #172237;
  --va-chrome-2: #10192a;
  --va-border: #35435a;
  --va-text: #d7dfeb;
  --va-muted: #8594aa;
  display: grid;
  grid-template-rows: 48px minmax(0, 1fr);
  grid-template-columns: 48px minmax(0, 1fr);
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  color: var(--va-text);
  background: #030405;
}
.va-topbar {
  z-index: 3;
  display: flex;
  grid-column: 1 / -1;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 6px 8px;
  background: var(--va-chrome);
  border-bottom: 1px solid #24334a;
}
.va-brand,
.va-icon-button,
.va-rail-button,
.va-reset {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.va-brand {
  width: 34px;
  height: 34px;
  color: #61b6ff;
  background: #0b1523;
  border: 1px solid #29405d;
  border-radius: 5px;
  font-size: 19px;
}
.va-icon-button,
.va-rail-button,
.va-reset {
  width: 32px;
  height: 32px;
  padding: 0;
  color: var(--va-muted);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  cursor: pointer;
}
.va-icon-button:hover,
.va-rail-button:hover,
.va-reset:hover,
.va-rail-button.is-active {
  color: #f0f6ff;
  background: #22314a;
  border-color: var(--va-border);
}
.va-icon-button:focus-visible,
.va-rail-button:focus-visible,
.va-reset:focus-visible,
.va-legend-item:focus-visible {
  outline: 2px solid #3498db;
  outline-offset: 1px;
}
.va-disabled {
  opacity: 0.35;
  cursor: default;
}
.va-forward-icon {
  transform: rotate(180deg);
}
.va-project-pill {
  display: flex;
  align-items: center;
  gap: 8px;
  width: clamp(180px, 18vw, 260px);
  height: 34px;
  min-width: 0;
  padding: 0 12px;
  color: #eaf1fb;
  background: #1d2a41;
  border: 1px solid #465873;
  border-radius: 5px;
}
.va-project-pill span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.va-topbar-spacer,
.va-rail-spacer {
  flex: 1;
}
.va-mock-badge {
  padding: 3px 8px;
  color: #8ea2ba;
  background: #111b2c;
  border: 1px solid #2f4058;
  border-radius: 4px;
  font-size: 12px;
}
.va-total {
  height: 32px;
  padding: 6px 10px;
  color: #cad5e5;
  background: #101a2b;
  border: 1px solid #3b4a63;
  border-radius: 4px;
  font-variant-numeric: tabular-nums;
}
.va-rail {
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 8px 6px;
  background: var(--va-chrome);
  border-right: 1px solid #24334a;
}
.va-rail-button {
  font-size: 18px;
}
.va-stage {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #030405;
}
.va-chart {
  position: absolute;
  inset: 0;
}
.va-color-control,
.va-legend,
.va-footer-tools {
  position: absolute;
  z-index: 2;
}
.va-color-control {
  top: 8px;
  left: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  color: #9ba9bb;
  font-size: 12px;
}
.va-select-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding-left: 9px;
  background: var(--va-chrome-2);
  border: 1px solid var(--va-border);
  border-radius: 5px;
}
.va-select-wrap select {
  width: 170px;
  height: 30px;
  padding: 0 26px 0 2px;
  color: #c7d2e2;
  appearance: auto;
  background: transparent;
  border: 0;
  outline: 0;
}
.va-control-button {
  background: var(--va-chrome-2);
  border-color: var(--va-border);
}
.va-legend {
  top: 8px;
  right: 8px;
  display: flex;
  flex-direction: column;
  width: 188px;
  padding: 8px;
  background: rgba(20, 31, 49, 0.94);
  border: 1px solid #2c3a50;
  border-radius: 5px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
}
.va-legend-item {
  display: grid;
  grid-template-columns: 10px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  min-height: 29px;
  padding: 4px 6px;
  color: #d3dce9;
  text-align: left;
  background: transparent;
  border: 0;
  border-radius: 3px;
  cursor: pointer;
}
.va-legend-item:hover {
  background: #26344b;
}
.va-legend-item.is-muted {
  opacity: 0.38;
}
.va-legend-item span:nth-child(2) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.va-legend-item span:last-child {
  color: #8291a7;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.va-legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.va-footer-tools {
  right: 10px;
  bottom: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  color: #aab5c4;
  font-size: 12px;
}
.va-reset {
  width: 28px;
  height: 28px;
}
.va-scale {
  width: 42px;
  height: 6px;
  border-right: 1px solid #d2dae5;
  border-bottom: 1px solid #d2dae5;
  border-left: 1px solid #d2dae5;
}
@media (width <= 720px) {
  .vector-atlas {
    grid-template-columns: 40px minmax(0, 1fr);
  }
  .va-mock-badge,
  .va-topbar > .va-icon-button:nth-of-type(2),
  .va-topbar > .va-icon-button:nth-last-child(1) {
    display: none;
  }
  .va-project-pill {
    width: min(44vw, 220px);
  }
  .va-total {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .va-legend {
    width: 156px;
  }
  .va-select-wrap select {
    width: 124px;
  }
}
</style>
