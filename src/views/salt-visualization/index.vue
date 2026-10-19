<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { theme, message } from "ant-design-vue";
import {
  CaretRightOutlined,
  PauseOutlined,
  StopOutlined,
  TableOutlined,
  BarChartOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
  CloseOutlined,
  SettingOutlined,
} from "@ant-design/icons-vue";
import text from "@/locales/messages/salt";
import { getPublicImageUrl } from "@/utils/common";
const logoSrc = getPublicImageUrl("logo/Logo128.png");
import { samples, dimensions, type Dimension } from "./model";
import {
  candidateColor,
  selectedColor,
  darkCandidateColor,
  activeSelection,
  labelColor,
} from "./colors";
import { useVisualization } from "./useVisualization";
import EmbeddingCanvas from "./components/EmbeddingCanvas.vue";
import DistributionPanel from "./components/DistributionPanel.vue";
import SamplePanel from "./components/SamplePanel.vue";
import LabelLegendFilter from "./components/LabelLegendFilter.vue";
import SampleDetail from "./components/SampleDetail.vue";
import IterationTimeline from "./components/IterationTimeline.vue";
const legendDimension = ref<Dimension | "all">("all");
// 顺序遵循探索入口要求，不改变底层标签模型或轮次配色。
const legendOrder: Dimension[] = [
  "weather",
  "timeOfDay",
  "lighting",
  "roadType",
  "vehicleDensity",
  "trafficAccident",
];
const legendOptions = [
  { value: "all", label: text.allValues },
  ...legendOrder.map((key) => ({
    value: key,
    label: dimensions.find((item) => item.key === key)!.label,
  })),
];

const state = useVisualization();
/** 全部是清除六维限制的显式入口，具体维度切换保留组合条件。 */
function handleLegendDimension(value: Dimension | "all") {
  legendDimension.value = value;
  if (value === "all") state.clearFilters();
}
const {
  filters,
  round,
  targetRound,
  speed,
  playing,
  stopped,
  completed,
  reduced,
  samplePanelOpen,
  chartPanelOpen,
  circles,
  contours,
  labels,
  activeId,
  page,
  view,
  snapshot,
  filtered,
  pageRows,
  facetData,
  active,
  covered,
  stats,
} = state;
// 标签着色仅用于当前展示维度的显式选项，与共享筛选统计独立。
const labelPointColors = computed(() => {
  const result = new Map<string, string>();
  const dimension = legendDimension.value;
  if (dimension === "all" || !filters[dimension].length) return result;
  for (const sample of filtered.value) {
    result.set(sample.id, labelColor(dimension, sample[dimension]));
  }
  return result;
});
const root = ref<HTMLElement>(),
  workspace = ref<HTMLElement>(),
  map = ref<InstanceType<typeof EmbeddingCanvas>>();
/** 筛选区重置同时恢复全部数据和默认视角，保留轮次与图层。 */
function handleLegendReset() {
  handleLegendDimension("all");
  map.value?.reset();
}
const fullscreen = ref(false);
const settingsOpen = ref(false);
/** 两个底部抽屉互斥，避免层叠遮挡关闭入口。 */
function toggleSamples() {
  settingsOpen.value = false;
  samplePanelOpen.value = !samplePanelOpen.value;
  chartPanelOpen.value = false;
}
/** 分布展开不挤压星云画布，保留原有筛选状态。 */
function toggleDistribution() {
  settingsOpen.value = false;
  chartPanelOpen.value = !chartPanelOpen.value;
  samplePanelOpen.value = false;
}
/** 设置与两个底部抽屉互斥，切换仅改变可见性。 */
function toggleSettings() {
  settingsOpen.value = !settingsOpen.value;
  samplePanelOpen.value = false;
  chartPanelOpen.value = false;
}
const popupContainer = () => root.value ?? document.body;
const darkMode = ref(true);
const themeConfig = computed(() => ({
  algorithm: darkMode.value ? theme.darkAlgorithm : theme.defaultAlgorithm,
  token: {
    colorPrimary: darkMode.value ? "#6b9eff" : "#1677ff",
    colorBgContainer: darkMode.value ? "#111720" : "#ffffff",
    colorBgElevated: darkMode.value ? "#171e29" : "#ffffff",
    colorBorder: darkMode.value ? "#303b4d" : "#d9d9d9",
    colorText: darkMode.value ? "#e8eef8" : "#262626",
    colorTextSecondary: darkMode.value ? "#a3b2ca" : "#595959",
    borderRadius: 6,
    controlHeight: 32,
    fontSize: 12,
  },
}));
const legend = computed(() => [
  {
    label: "候选点",
    color: darkMode.value ? darkCandidateColor : candidateColor,
  },
  { label: text.selectedSample, color: selectedColor },
]);
/** 页面全屏失败明确提示，避免显示无响应的按钮。 */
async function handleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await root.value?.requestFullscreen();
  } catch {
    message.info(text.unsupportedFullscreen);
  }
}
/** 全屏状态以浏览器事件为准，包括用户按Esc退出。 */
function syncFullscreen() {
  fullscreen.value = !!document.fullscreenElement;
}
onMounted(() => document.addEventListener("fullscreenchange", syncFullscreen));
onBeforeUnmount(() => {
  document.removeEventListener("fullscreenchange", syncFullscreen);
});
</script>
<template>
  <a-config-provider :theme="themeConfig" :get-popup-container="popupContainer">
    <main
      ref="root"
      class="salt-visualization"
      :class="{ 'sv-reduced': reduced, 'sv-dark': darkMode }"
    >
      <div
        ref="workspace"
        class="sv-workspace"
        :class="{ 'sv-workspace--charts': chartPanelOpen }"
      >
        <div class="sv-main">
          <section class="sv-map-panel">
            <EmbeddingCanvas
              ref="map"
              :rows="filtered"
              :label-colors="labelPointColors"
              :stopped="stopped"
              :completed="completed"
              :label-dimension="legendDimension"
              :snapshot="snapshot"
              :target="targetRound"
              :active-id="activeId"
              :covered="covered"
              :circles="circles"
              :contours="contours"
              :labels="labels"
              :reduced="reduced"
              :dark="darkMode"
              @select="state.select"
            >
              <template #tools>
                <div class="sv-actions">
                  <a-tooltip :title="text.samples" placement="top" color="#000"
                    ><a-button
                      class="sv-tool-secondary sv-tool-group-start"
                      :class="{ 'sv-active': samplePanelOpen }"
                      :aria-pressed="samplePanelOpen"
                      :aria-label="text.samples"
                      @click="toggleSamples"
                      ><TableOutlined /></a-button
                  ></a-tooltip>
                  <a-tooltip :title="text.charts" placement="top" color="#000"
                    ><a-button
                      class="sv-tool-secondary"
                      :class="{ 'sv-active': chartPanelOpen }"
                      :aria-pressed="chartPanelOpen"
                      :aria-label="text.charts"
                      @click="toggleDistribution"
                      ><BarChartOutlined /></a-button
                  ></a-tooltip>
                  <a-tooltip :title="text.settings" placement="top" color="#000"
                    ><a-button
                      class="sv-tool-secondary"
                      :class="{ 'sv-active': settingsOpen }"
                      :aria-pressed="settingsOpen"
                      :aria-label="text.settings"
                      @click="toggleSettings"
                      ><SettingOutlined /></a-button
                  ></a-tooltip>

                  <a-tooltip
                    :title="
                      playing ? text.pauseIterations : text.playIterations
                    "
                    placement="top"
                    color="#000"
                  >
                    <a-button
                      :class="{ 'sv-active': playing }"
                      :aria-label="
                        playing ? text.pauseIterations : text.playIterations
                      "
                      :aria-pressed="playing"
                      @click="playing ? state.pause() : state.play()"
                    >
                      <PauseOutlined v-if="playing" /><CaretRightOutlined
                        v-else
                      />
                    </a-button>
                  </a-tooltip>
                  <a-tooltip
                    :title="text.stopIterations"
                    placement="top"
                    color="#000"
                  >
                    <a-button
                      :aria-label="text.stopIterations"
                      @click="state.stop"
                      ><StopOutlined
                    /></a-button>
                  </a-tooltip>
                  <a-tooltip
                    :title="fullscreen ? text.exitFullscreen : text.fullscreen"
                    placement="top"
                    color="#000"
                    ><a-button
                      :class="{ 'sv-active': fullscreen }"
                      :aria-pressed="fullscreen"
                      :aria-label="
                        fullscreen ? text.exitFullscreen : text.fullscreen
                      "
                      @click="handleFullscreen"
                      ><FullscreenExitOutlined
                        v-if="fullscreen" /><FullscreenOutlined
                        v-else /></a-button
                  ></a-tooltip>
                </div>
              </template>
              <div class="sv-legend">
                <span v-for="item in legend" :key="item.label"
                  ><i :style="{ background: item.color }" />{{
                    item.label
                  }}</span
                >
                <span class="sv-legend-status"
                  ><b
                    class="sv-new-ring"
                    :style="{
                      background: activeSelection.color,
                      boxShadow: `inset 0 0 0 2px ${activeSelection.halo}`,
                    }"
                  />{{ text.newSample }}</span
                >
                <span><b class="sv-view-ring" />{{ text.viewing }}</span>
              </div>
              <section class="sv-overview" aria-label="SALT 概览">
                <div id="salt-overview-content" class="sv-overview-content">
                  <div class="sv-brand">
                    <img
                      class="sv-platform-logo"
                      :src="logoSrc"
                      alt="顺昌平台 LOGO"
                    />
                    <div>
                      <h1>{{ text.title }}</h1>
                      <p>{{ text.project }}</p>
                    </div>
                  </div>
                </div>
              </section>
              <div
                class="sv-stats sv-top-stats"
                role="region"
                aria-label="迭代指标"
              >
                <div>
                  <span>迭代轮次</span
                  ><Transition name="sv-number" mode="out-in"
                    ><strong :key="round" class="sv-round-value"
                      >R{{ round }}</strong
                    ></Transition
                  >
                </div>
                <div>
                  <span>{{ text.added }}</span
                  ><Transition name="sv-number" mode="out-in"
                    ><strong :key="stats.added" data-testid="added-count"
                      ><span class="font-lg">+</span>{{ stats.added }}</strong
                    ></Transition
                  >
                </div>
                <div>
                  <span>{{ text.annotated }}</span
                  ><Transition name="sv-number" mode="out-in"
                    ><strong
                      :key="stats.annotated"
                      data-testid="annotated-count"
                      >{{ stats.annotated }}</strong
                    ></Transition
                  >
                </div>
                <div>
                  <span>{{ text.totalSamples }}</span>
                  <strong data-testid="total-count">{{
                    samples.length
                  }}</strong>
                </div>
                <div>
                  <span>{{ text.coverage }}</span
                  ><Transition name="sv-number" mode="out-in"
                    ><strong :key="stats.coverage" data-testid="coverage"
                      >{{ stats.coverage.replace("%", "")
                      }}<span
                        v-if="stats.coverage.endsWith('%')"
                        class="font-lg"
                        >%</span
                      ></strong
                    ></Transition
                  >
                </div>
              </div>
              <LabelLegendFilter
                v-show="
                  !active &&
                  !settingsOpen &&
                  !samplePanelOpen &&
                  !chartPanelOpen
                "
                :dimension="legendDimension"
                :options="legendOptions"
                :popup-container="popupContainer"
                :data="facetData"
                :filters="filters"
                @dimension="handleLegendDimension"
                @toggle="state.toggleFilter"
                @reset-view="handleLegendReset"
              />
            </EmbeddingCanvas>
            <IterationTimeline
              v-show="!samplePanelOpen && !chartPanelOpen"
              :target="targetRound"
              :reduced="reduced"
              @go="state.goTo"
            />
          </section>
          <Transition name="sv-list-motion"
            ><div
              v-if="samplePanelOpen"
              class="sv-list"
              role="region"
              :aria-label="text.samples"
            >
              <SamplePanel
                :rows="pageRows"
                :total="filtered.length"
                :page="page"
                :view="view"
                :active="active"
                :snapshot="snapshot"
                :covered="covered"
                @select="state.select"
                @page="page = $event"
                @view="view = $event"
                @close="samplePanelOpen = false"
              /></div
          ></Transition>
          <Transition name="sv-list-motion"
            ><div
              v-if="chartPanelOpen"
              class="sv-list"
              role="region"
              :aria-label="text.distribution"
            >
              <DistributionPanel
                :data="facetData"
                :filters="filters"
                @toggle="state.toggleFilter"
                @clear="state.clearFilters"
                @close="chartPanelOpen = false"
              /></div
          ></Transition>
        </div>
        <Transition name="sv-detail-motion">
          <aside
            v-if="settingsOpen"
            class="sv-detail-drawer sv-settings-drawer"
            role="dialog"
            :aria-label="text.settings"
          >
            <header class="sv-detail-heading">
              <strong>{{ text.settings }}</strong>
              <a-button
                type="text"
                aria-label="关闭设置"
                title="关闭设置"
                @click="settingsOpen = false"
                ><CloseOutlined
              /></a-button>
            </header>
            <div class="sv-detail-body">
              <div class="sv-settings">
                <h3 class="sv-settings-caption">常规设置</h3>
                <div class="sv-setting-row">
                  <label>外观模式</label
                  ><a-select
                    v-model:value="darkMode"
                    popup-class-name="salt-setting-dropdown"
                    class="sv-compact-select"
                    aria-label="外观模式"
                    :options="[
                      { value: true, label: '深色' },
                      { value: false, label: '浅色' },
                    ]"
                  />
                </div>
                <div class="sv-setting-row">
                  <label>{{ text.speed }}</label>
                  <a-select
                    v-model:value="speed"
                    popup-class-name="salt-setting-dropdown"
                    class="sv-compact-select"
                    :aria-label="text.speed"
                    :options="[
                      { value: 0.5, label: '0.5×' },
                      { value: 1, label: '1×' },
                      { value: 2, label: '2×' },
                    ]"
                  />
                </div>
                <div class="sv-setting-row">
                  <label>减少动画</label
                  ><a-switch
                    v-model:checked="reduced"
                    size="small"
                    aria-label="减少动画"
                  />
                </div>
                <section class="sv-settings-group">
                  <h3>展示类型</h3>
                  <div class="sv-layer-menu">
                    <div class="sv-setting-row">
                      <label>{{ text.circles }}</label
                      ><a-switch
                        v-model:checked="circles"
                        :aria-label="text.circles"
                        size="small"
                      />
                    </div>
                    <div class="sv-setting-row">
                      <label>{{ text.contours }}</label
                      ><a-switch
                        v-model:checked="contours"
                        :aria-label="text.contours"
                        size="small"
                      />
                    </div>
                    <div class="sv-setting-row">
                      <label>{{ text.clusters }}</label
                      ><a-switch
                        v-model:checked="labels"
                        :aria-label="text.clusters"
                        size="small"
                      />
                    </div>
                    <div class="sv-setting-row">
                      <label>样本列表视图</label
                      ><a-select
                        v-model:value="view"
                        popup-class-name="salt-setting-dropdown"
                        aria-label="样本列表视图"
                        :options="[
                          { value: 'table', label: '表格' },
                          { value: 'cards', label: '卡片' },
                        ]"
                      />
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </aside>
        </Transition>
        <Transition name="sv-detail-motion">
          <aside
            v-if="active && !settingsOpen"
            class="sv-detail-drawer"
            role="dialog"
            :aria-label="text.detail"
          >
            <header class="sv-detail-heading">
              <strong>{{ text.detail }}</strong>
              <a-button
                type="text"
                :aria-label="text.close"
                :title="text.close"
                @click="state.select(null)"
                ><CloseOutlined
              /></a-button>
            </header>
            <div class="sv-detail-body">
              <SampleDetail
                :sample="active"
                :snapshot="snapshot"
                :covered="covered.has(active.id)"
                compact
              />
            </div>
          </aside>
        </Transition>
      </div>
    </main>
  </a-config-provider>
</template>
<style scoped>
.salt-visualization {
  --salt-card-width: 348px;
  --salt-tool-border: rgb(90 110 140 / 16%);
  --salt-heading-left: 44px;
  --salt-table-stripe: #f5f7fb;
  --salt-bg: #f5f7fb;
  --salt-panel: #ffffff;
  --salt-control: #f5f7fb;
  --salt-border: #f0f0f0;
  --salt-muted: #595959;
  --salt-text: #262626;
  --salt-blue: #1677ff;
  --salt-green: #089981;
  --salt-orange: #d46b08;
  --salt-secondary: #8c8c8c;
  --salt-input-border: #d9d9d9;
  --salt-track: #d9e0e9;
  --salt-active: #e6f4ff;
  --salt-active-border: #91caff;
  --salt-overlay: rgb(255 255 255 / 92%);
  --salt-glass: rgb(255 255 255 / 72%);
  --salt-stat-bg: #edf0f4;
  background: var(--salt-bg);
  color: var(--salt-text);
  height: 100dvh;
  min-width: 760px;
  display: flex;
  flex-direction: column;
  font-family:
    -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei",
    sans-serif;
  font-size: 0.14rem;
  overflow: hidden;
  color-scheme: light;
  font-variant-numeric: tabular-nums;
}
.salt-visualization.sv-dark {
  --salt-tool-border: rgb(160 185 220 / 12%);
  --salt-bg: #090c12;
  --salt-table-stripe: #111620;
  --salt-panel: #0c1017;
  --salt-control: #151b26;
  --salt-border: #222a38;
  --salt-muted: #a3b2ca;
  --salt-text: #e8eef8;
  --salt-blue: #6b9eff;
  --salt-green: #45d0b2;
  --salt-orange: #f9b85c;
  --salt-secondary: #8091ac;
  --salt-input-border: #303b4d;
  --salt-track: #303b4d;
  --salt-active: #203758;
  --salt-active-border: #4774b6;
  --salt-overlay: rgb(18 24 34 / 96%);
  --salt-glass: rgb(20 27 39 / 78%);
  --salt-stat-bg: #1b222d;
  color-scheme: dark;
  /* 大范围低对比色阶形成纵深，避免小面积高亮产生光斑。 */
  background:
    linear-gradient(
      to bottom,
      rgb(7 13 23 / 72%) 0,
      rgb(7 13 23 / 32%) 96px,
      rgb(7 13 23 / 0%) 188px
    ),
    radial-gradient(
      ellipse at 50% 48%,
      transparent 25%,
      rgb(2 5 10 / 48%) 100%
    ),
    radial-gradient(
      ellipse 64% 70% at 52% 51%,
      #122033 0%,
      #0c1522 46%,
      transparent 82%
    ),
    linear-gradient(150deg, #080e18 0%, #090e16 58%, #060a11 100%);
}
.sv-dark .sv-map-panel :deep(.salt-canvas),
.sv-dark .sv-map-panel :deep(.salt-timeline) {
  background: transparent;
}
.salt-visualization :deep(*) {
  box-sizing: border-box;
  scrollbar-width: thin;
  scrollbar-color: var(--salt-track) var(--salt-bg);
}
.salt-visualization :deep(button:focus-visible) {
  outline: 2px solid #88b7ff;
  outline-offset: 2px;
}
.sv-header {
  min-height: 88px;
  flex-shrink: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 24px 0 var(--salt-heading-left);
  border-bottom: 1px solid var(--salt-border);
  background: var(--salt-panel);
  gap: 20px;
}
.sv-brand {
  display: flex;
  align-items: center;
  gap: 14px;
  white-space: nowrap;
}
.sv-brand h1 {
  font-size: 0.22rem;
  font-weight: 600;
  letter-spacing: 0.4px;
  color: var(--salt-text);
  margin: 0;
}
.sv-brand p {
  margin: 4px 0 0;
  font-size: 0.12rem;
  color: var(--salt-muted);
  letter-spacing: 0.3px;
}
.sv-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
.sv-actions .ant-btn {
  background: var(--salt-panel);
  color: var(--salt-muted);
  border-color: var(--salt-border);
  box-shadow: none;
  width: 40px;
  height: 40px;
  padding: 0;
  border-radius: 8px;
  border-color: var(--salt-input-border);
  color: var(--salt-text);
  font-size: 16px;
  flex-shrink: 0;
}
.sv-actions .sv-appearance {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.sv-appearance svg {
  display: block;
  flex-shrink: 0;
}
.sv-actions .sv-active {
  background: var(--salt-active);
  color: var(--salt-blue);
  border-color: var(--salt-active-border);
}
.sv-count {
  font-size: 0.12rem;
  background: #1677ff33;
  padding: 0 5px;
  border-radius: 3px;
  position: absolute;
  top: -6px;
  right: -5px;
  background: var(--salt-blue);
  color: white;
}
.sv-divider {
  width: 1px;
  height: 20px;
  background: var(--salt-border);
  margin: 0 3px;
}
.sv-filter-status {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 0.12rem;
  color: var(--salt-muted);
  margin-right: 8px;
}
.sv-chips {
  display: flex;
  gap: 6px;
  overflow: auto;
  max-width: 240px;
}
.sv-chips button {
  border: 1px solid var(--salt-active-border);
  border-radius: 4px;
  color: var(--salt-blue);
  background: var(--salt-active);
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 2px 7px;
  cursor: pointer;
  font-size: 0.12rem;
  white-space: nowrap;
}
.sv-clear {
  background: none;
  border: 0;
  color: var(--salt-blue);
  font-size: 0.12rem;
  cursor: pointer;
  white-space: nowrap;
}
.sv-workspace {
  --salt-workspace-top: 0px;
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  padding: 0;
  gap: 12px;
}
.sv-main {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1;
  min-width: 0;
  min-height: 0;
}
.sv-map-panel {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 0;
  border-radius: 0;
  overflow: hidden;
}
.sv-legend {
  position: absolute;
  bottom: 128px;
  left: 88px;
  z-index: 2;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 20px;
  padding: 0;
  color: var(--salt-muted);
  font-size: 0.12rem;
  background: transparent;
  border-radius: 0;
  pointer-events: none;
}
.sv-legend > span {
  display: flex;
  align-items: center;
  gap: 6px;
}
.sv-legend i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.sv-legend .sv-legend-status {
  margin: 0;
}
.sv-new-ring,
.sv-view-ring {
  width: 8px;
  height: 8px;
  display: inline-block;
  flex-shrink: 0;
}
.sv-new-ring {
  border: 0;
  border-radius: 50%;
  background: #1935bf;
  box-shadow: inset 0 0 0 2px rgb(127 141 228 / 65%);
}
.sv-view-ring {
  border: 1px solid var(--salt-blue);
  background: transparent;
  box-shadow: 0 0 0 2px #1677ff33;
}
.sv-list {
  position: absolute;
  inset: var(--salt-plot-top, 188px) 80px 48px;
  z-index: 12;
  overflow: hidden;
  border-radius: 4px;
  background: var(--salt-panel);
  backdrop-filter: blur(12px);
}
.sv-charts {
  width: 360px;
  min-width: 0;
  flex-shrink: 0;
  border: 0;
  border-radius: 8px;
  overflow: hidden;
}
.sv-settings {
  width: 240px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sv-settings > strong {
  font-size: 0.14rem;
}
.sv-setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}
.sv-setting-row .ant-select {
  width: 100px;
  flex-shrink: 0;
}
.sv-setting-row .ant-select.sv-compact-select {
  width: 100px;
  flex-shrink: 0;
}
.sv-layer-menu {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 8px;
}
.sv-layer-menu .ant-checkbox-wrapper {
  margin: 0;
}
.sv-reduced :deep(*) {
  animation: none !important;
  transition: none !important;
}
@media (max-width: 1200px) {
  .sv-workspace {
    --salt-plot-top: 288px;
  }
  .sv-header {
    flex-wrap: wrap;
    padding: 16px 20px 16px var(--salt-heading-left);
    gap: 12px;
  }
  .sv-actions {
    margin-left: auto;
  }
}
@media (max-width: 1600px) {
  .sv-charts {
    width: 320px;
  }
  .sv-header {
    padding: 0 20px 0 var(--salt-heading-left);
  }
  .sv-actions {
    gap: 6px;
  }
}
@media (max-width: 1300px) {
  .sv-charts {
    width: 300px;
  }
  .sv-action-label {
    display: none;
  }
}
@media (max-width: 1150px) {
  .sv-charts {
    position: absolute;
    right: 12px;
    top: 127px;
    bottom: 26px;
    z-index: 10;
    box-shadow: -12px 0 40px #00000014;
  }
  .sv-workspace--charts .sv-main {
    opacity: 1;
  }
  .sv-dataset {
    display: none;
  }
  .sv-brand h1 {
    font-size: 0.18rem;
  }
  .sv-mock {
    display: none;
  }
}
@media (max-height: 810px) {
  .sv-header {
    height: 64px;
  }
  .sv-workspace {
    --salt-workspace-top: 0px;
    padding-top: 0;
    gap: 8px;
  }
  .sv-main {
    gap: 8px;
  }
}
@media (max-width: 1300px) and (max-height: 810px) {
  .sv-filter-bar {
    height: 32px;
  }
  .sv-footer {
    height: 22px;
  }
  .sv-map-panel :deep(.salt-timeline) {
    height: 56px;
  }
}
.sv-list-motion-enter-active,
.sv-list-motion-leave-active {
  transition:
    transform 0.25s,
    opacity 0.2s;
}
.sv-list-motion-enter-from,
.sv-list-motion-leave-to {
  transform: translateY(100%);
  opacity: 0;
  overflow: hidden;
}
.sv-detail-drawer {
  position: absolute;
  top: calc(var(--salt-plot-top, 188px) + var(--salt-workspace-top));
  bottom: 168px;
  right: 80px;
  width: min(400px, calc(100% - 160px));
  z-index: 20;
  background: var(--salt-glass);
  backdrop-filter: blur(12px);
  box-shadow: -12px 0 32px rgb(0 0 0 / 18%);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.sv-detail-heading {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  font-size: 0.16rem;
}
.sv-detail-body {
  min-height: 0;
  padding: 0 20px 20px;
  overflow: auto;
  flex: 1;
}
.sv-detail-body :deep(.sd-preview) {
  height: auto;
  aspect-ratio: 16 / 9;
}
.sv-note-label {
  display: flex;
  justify-content: space-between;
  margin: 24px 0 8px;
}
.sv-note-label small {
  color: var(--salt-secondary);
}
.sv-detail-motion-enter-active,
.sv-detail-motion-leave-active {
  transition: transform 0.25s;
}
.sv-detail-motion-enter-from,
.sv-detail-motion-leave-to {
  transform: translateX(100%);
}
.sv-chart-motion-enter-active,
.sv-chart-motion-leave-active {
  transition:
    width 0.2s,
    opacity 0.2s;
}
.sv-chart-motion-enter-from,
.sv-chart-motion-leave-to {
  width: 0;
  opacity: 0;
}

.sv-stats {
  position: absolute;
  z-index: 2;
  top: 16px;
  left: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  pointer-events: none;
}
.sv-stats > div {
  width: 138px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--salt-stat-bg);
  backdrop-filter: blur(8px);
  border-radius: 0;
}
.sv-stats > div > span {
  color: var(--salt-muted);
  font-size: 0.12rem;
}
.sv-stats strong {
  font-size: 0.28rem;
  font-weight: 600;
  line-height: 1.2;
}
.sv-stats .sv-orange {
  color: var(--salt-orange);
}
.sv-stats .sv-green {
  color: var(--salt-green);
}
@media (max-height: 800px) {
  .salt-visualization {
    --salt-heading-left: 38px;
  }
  .sv-stats {
    top: 10px;
    left: 12px;
    gap: 8px;
  }
  .sv-stats > div {
    width: 122px;
    padding: 10px 14px;
    gap: 4px;
  }
  .sv-stats strong {
    font-size: 0.24rem;
  }
}

.sv-header {
  justify-content: flex-end;
}
/* 顶部按参考图统一文字层级，指标留白独立于数值长度。 */
.sv-overview {
  position: absolute;
  top: 48px;
  left: 48px;
  z-index: 3;
  width: max-content;
  max-width: calc(100% - 80px);
  background: transparent;
  border-radius: 2px;
}
.sv-overview-content {
  height: 60px;
  padding: 0;
  display: flex;
  align-items: center;
}
.sv-overview .sv-brand {
  gap: 14px;
  white-space: nowrap;
}
.sv-overview .sv-brand h1 {
  font-size: 0.24rem;
  line-height: 32px;
}
.sv-overview .sv-brand p {
  white-space: nowrap;
  font-size: 0.14rem;
  line-height: 20px;
  margin-top: 8px;
}
.sv-top-stats {
  top: 48px;
  right: 80px;
  left: auto;
  height: 60px;
  display: grid;
  grid-template-columns: repeat(4, 100px) max-content;
  gap: 44px;
  width: max-content;
}
.sv-top-stats > div {
  width: auto;
  padding: 0;
  justify-content: center;
  gap: 8px;
  background: transparent;
  backdrop-filter: none;
}
.sv-top-stats strong {
  font-weight: 500;
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.5px;
  color: var(--salt-text);
  font-size: 0.28rem;
  line-height: 34px;
}
.sv-top-stats > div > span {
  font-size: 0.12rem;
  line-height: 18px;
  letter-spacing: 0;
}
@media (max-width: 1200px) {
  .sv-top-stats {
    top: 148px;
    right: 80px;
    width: min(644px, calc(100% - 80px));
    grid-template-columns: repeat(4, minmax(0, 1fr)) max-content;
    gap: 24px;
  }
}
.sv-actions {
  display: contents;
}
.sv-divider {
  display: none;
}
.sv-actions .ant-btn {
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border-color: var(--salt-tool-border);
  color: var(--salt-muted);
  border-radius: 5px;
  transition:
    background-color 160ms,
    border-color 160ms,
    color 160ms;
}
/* 维度筛选回到右上角，底部恢复纯操作工具栏。 */
.sv-map-panel :deep(.sc-zoom) {
  right: 80px;
}
.sv-actions .sv-tool-secondary {
  order: 1;
}
.sv-actions .sv-tool-group-start {
  margin-left: 8px;
}
.sv-actions .ant-btn:hover {
  background: #000;
  color: #fff;
}
.sv-filter-status {
  position: absolute;
  right: 82px;
  bottom: 0;
  max-width: 320px;
}
.sv-platform-logo {
  width: 40px;
  height: 40px;
  object-fit: contain;
  flex-shrink: 0;
  display: block;
}
.sv-settings {
  width: 350px;
  max-height: min(620px, calc(100dvh - 48px));
  overflow-y: auto;
}
.sv-settings :deep(.ant-collapse-content-box) {
  padding: 8px 0;
}
.sv-settings :deep(.ant-collapse-header) {
  padding-left: 0;
}
.sv-settings {
  width: 320px;
  padding: 12px;
}
.sv-settings > strong {
  font-size: 0.16rem;
  margin-bottom: 4px;
}
.sv-setting-row {
  min-height: 34px;
  gap: 16px;
}
.sv-settings :deep(.ant-collapse) {
  margin-top: 4px;
  border-top: 1px solid var(--salt-border);
}
.sv-settings :deep(.ant-collapse-header) {
  padding: 12px 0 !important;
  align-items: center;
}
.sv-settings .sv-layer-menu {
  padding: 0;
  gap: 14px;
}
.sv-actions .ant-btn:hover {
  border-color: #000;
}
.sv-settings {
  gap: 8px;
  padding: 8px;
}
.sv-settings > strong {
  margin-bottom: 8px;
}
.sv-settings-caption,
.sv-settings-group h3 {
  font-size: 0.13rem;
  font-weight: 400;
  color: var(--salt-muted);
  margin: 8px 0 10px;
}
.sv-settings-group {
  margin-top: 12px;
}
.sv-settings .sv-setting-row {
  min-height: 48px;
  padding: 10px 14px;
  background: var(--salt-control);
  border-radius: 4px;
}
.sv-settings .sv-setting-row label {
  color: var(--salt-text);
}
.sv-settings .sv-layer-menu {
  gap: 8px;
}
.sv-settings .sv-setting-row :deep(.ant-select-selector) {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
}
.salt-visualization :deep(.salt-setting-dropdown) {
  background: var(--salt-stat-bg);
  border: 1px solid var(--salt-border);
  box-shadow: 0 6px 18px rgb(0 0 0 / 14%);
}
.salt-visualization
  :deep(.salt-setting-dropdown .ant-select-item-option-selected) {
  background: color-mix(in srgb, var(--salt-blue) 14%, var(--salt-stat-bg));
  color: var(--salt-text);
  font-weight: 400;
}
.salt-visualization
  :deep(
    .salt-setting-dropdown
      .ant-select-item-option-active:not(.ant-select-item-option-selected)
  ) {
  background: var(--salt-control);
}
.salt-visualization :deep(.salt-settings-overlay .ant-popover-inner) {
  background: var(--salt-glass);
  backdrop-filter: blur(12px);
  border-radius: 8px;
}
.sv-actions .ant-btn.sv-active,
.sv-actions .ant-btn.sv-active:hover {
  background: #3563f5;
  border-color: #3563f5;
  color: #fff;
}
.sv-settings {
  height: min(560px, calc(100dvh - 140px));
  max-height: none;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.sv-settings-drawer .sv-settings {
  width: 100%;
  height: auto;
  max-height: none;
  padding: 0;
  overflow: visible;
}
.sv-settings .sv-setting-row {
  background: var(--salt-stat-bg);
}
.sv-settings > * {
  flex-shrink: 0;
}
@media (max-width: 1300px) and (max-height: 810px) {
  .sv-detail-drawer {
    bottom: 168px;
  }
}
.sv-number-enter-active,
.sv-number-leave-active {
  transition:
    opacity 140ms ease,
    transform 140ms ease;
}
.sv-number-enter-from {
  opacity: 0;
  transform: translateY(3px);
}
.sv-number-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}
.sv-reduced .sv-number-enter-active,
.sv-reduced .sv-number-leave-active {
  transition: none;
}
</style>
