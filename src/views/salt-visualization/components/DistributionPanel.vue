<script setup lang="ts">
import { computed } from "vue";
import { CloseOutlined } from "@ant-design/icons-vue";
import text from "@/locales/messages/salt";
import type { Dimension, Filters } from "../model";
import type { facets } from "../selectors";
const props = defineProps<{
  data: ReturnType<typeof facets>;
  filters: Filters;
}>();
const emit = defineEmits<{
  toggle: [key: Dimension, value: string];
  clear: [key: Dimension];
  close: [];
}>();
const displayOrder: Dimension[] = [
  "weather",
  "vehicleDensity",
  "trafficAccident",
  "timeOfDay",
  "roadType",
  "lighting",
];
// 色彩仅区分当前图表的标签取值，与星云的轮次颜色含义独立。
const palette = ["#6b9eff", "#45c8b8", "#a58aee", "#e8b465", "#df86ab"];
/** 分面统计保持原口径，仅派生可直接用于模板的图形数据。 */
const cards = computed(() =>
  [...props.data]
    .sort((a, b) => displayOrder.indexOf(a.key) - displayOrder.indexOf(b.key))
    .map((facet) => {
      let offset = 0;
      const max = Math.max(1, ...facet.rows.map((row) => row.count));
      const rows = facet.rows.map((row, index) => {
        const color = palette[index % palette.length]!;
        const start = offset;
        offset += row.percent;
        return {
          ...row,
          color,
          width: `${(row.count / max) * 100}%`,
          ratio: `${row.percent.toFixed(1)}%`,
          segment: `${color} ${start}% ${offset}%`,
          selected: props.filters[facet.key].includes(row.value),
        };
      });
      return {
        ...facet,
        rows,
        // 少量类别适合环形占比；长标签采用横条便于逐项比较。
        donut:
          facet.key === "weather" ||
          facet.key === "vehicleDensity" ||
          facet.key === "trafficAccident",
        selected: props.filters[facet.key].length,
        // 无匹配样本时不用虚构等分圆，保留中性空环。
        background: facet.total
          ? `conic-gradient(${rows.map((row) => row.segment).join(",")})`
          : "var(--salt-control)",
      };
    }),
);
</script>
<template>
  <section class="salt-distribution">
    <header class="sdp-heading">
      <strong>{{ text.distribution }}</strong>
      <a-button
        type="text"
        :title="text.chartClose"
        :aria-label="text.chartClose"
        @click="emit('close')"
        ><CloseOutlined
      /></a-button>
    </header>
    <div class="sdp-scroll">
      <p class="sdp-hint">{{ text.facetHint }} · 点击标签可筛选样本</p>
      <div class="sdp-grid">
        <section
          v-for="facet in cards"
          :key="facet.key"
          class="sdp-card"
          :aria-label="facet.label"
        >
          <header class="sdp-card-head">
            <div>
              <h3>{{ facet.label }}</h3>
              <span
                >{{ facet.rows.length }} 类标签 ·
                {{ facet.total.toLocaleString() }} 条样本</span
              >
            </div>
            <a-button
              v-if="facet.selected"
              type="text"
              class="sdp-clear"
              @click="emit('clear', facet.key)"
              >{{ text.clear }} ({{ facet.selected }})</a-button
            >
          </header>
          <div class="sdp-chart" :class="{ 'sdp-chart--donut': facet.donut }">
            <div
              v-if="facet.donut"
              class="sdp-donut"
              :style="{ background: facet.background }"
              aria-hidden="true"
            >
              <div>
                <strong>{{ facet.total.toLocaleString() }}</strong
                ><span>{{ facet.total ? "样本总量" : "暂无样本" }}</span>
              </div>
            </div>
            <div class="sdp-rows">
              <div class="sdp-caption">
                <span>标签</span
                ><span class="sdp-values"
                  ><span>数量</span><span>占比</span></span
                >
              </div>
              <button
                v-for="row in facet.rows"
                :key="row.value"
                class="sdp-row"
                :class="{
                  'sdp-row--selected': row.selected,
                  'sdp-row--legend': facet.donut,
                }"
                :aria-pressed="row.selected"
                :aria-label="`${facet.label} ${row.value} ${row.count}`"
                @click="emit('toggle', facet.key, row.value)"
              >
                <span class="sdp-label"
                  ><i :style="{ background: row.color }" />{{ row.value }}</span
                >
                <span class="sdp-values"
                  ><span>{{ row.count.toLocaleString() }}</span
                  ><span>{{ row.ratio }}</span></span
                >
                <span v-if="!facet.donut" class="sdp-track"
                  ><span :style="{ width: row.width, background: row.color }"
                /></span>
              </button>
              <p v-if="!facet.total" class="sdp-empty">
                当前筛选条件下暂无样本
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  </section>
</template>
<style scoped>
.salt-distribution {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  color: var(--salt-text);
}
.sdp-heading {
  height: 64px;
  flex-shrink: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 24px;
}
.sdp-heading strong {
  font-size: 0.16rem;
  font-weight: 600;
}
.sdp-heading .ant-btn {
  width: 28px;
  height: 27px;
  padding: 0;
}
/* 标题独立固定，卡片内容仅在抽屉内部滚动。 */
.sdp-scroll {
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 0 24px 24px;
}
.sdp-hint {
  margin: 0 0 20px;
  color: var(--salt-muted);
  font-size: 0.12rem;
}
.sdp-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  align-items: stretch;
}
.sdp-card {
  padding: 24px;
  border-radius: 4px;
  background: var(--salt-control);
  min-width: 0;
}
.sdp-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 24px;
}
.sdp-card-head h3 {
  font-size: 0.14rem;
  font-weight: 500;
  color: var(--salt-text);
  margin: 0 0 8px;
}
.sdp-card-head span {
  color: var(--salt-muted);
  font-size: 0.12rem;
}
.sdp-clear {
  color: var(--salt-blue);
  font-size: 0.12rem;
}
.sdp-chart {
  min-height: 220px;
}
.sdp-chart--donut {
  display: flex;
  align-items: center;
  gap: 24px;
}
/* 环形占比辅以完整文字图例，颜色不承担唯一的信息表达。 */
.sdp-donut {
  width: 152px;
  height: 152px;
  flex-shrink: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
}
.sdp-donut > div {
  width: 116px;
  height: 116px;
  border-radius: 50%;
  background: var(--salt-panel);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.sdp-donut strong {
  font-size: 0.24rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.sdp-donut span {
  font-size: 0.12rem;
  color: var(--salt-muted);
}
.sdp-rows {
  flex: 1;
  min-width: 0;
}
.sdp-chart--donut .sdp-rows {
  align-self: flex-start;
  flex: 0 1 50%;
  margin-left: auto;
}
.sdp-caption {
  padding: 0 8px;
  display: flex;
  justify-content: space-between;
  color: var(--salt-muted);
  font-size: 0.12rem;
  margin-bottom: 12px;
}
.sdp-row {
  width: 100%;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 9px 12px;
  border: 0;
  background: transparent;
  color: var(--salt-text);
  padding: 10px 8px;
  margin-bottom: 4px;
  border-radius: 4px;
  font-size: 0.12rem;
  cursor: pointer;
  text-align: left;
}
.sdp-row:hover {
  background: var(--salt-panel);
}
.sdp-row--selected {
  background: var(--salt-active);
  box-shadow: inset 2px 0 var(--salt-blue);
}
.sdp-label {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
.sdp-label i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
.sdp-values {
  display: grid;
  grid-template-columns: 48px 48px;
  text-align: right;
  gap: 20px;
  font-variant-numeric: tabular-nums;
}
.sdp-values > span {
  color: var(--salt-muted);
  min-width: 44px;
  text-align: right;
}
.sdp-track {
  grid-column: 1 / -1;
  height: 6px;
  background: var(--salt-bg);
  border-radius: 2px;
  overflow: hidden;
}
.sdp-track > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  transition: width 0.2s;
}
/* 环形图图例三列均分，数量置中，避免挤在占比旁边。 */
.sdp-chart--donut .sdp-caption,
.sdp-row--legend {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 12px;
}
.sdp-chart--donut .sdp-values {
  display: contents;
}
.sdp-chart--donut .sdp-values > span:first-child {
  text-align: center;
}
.sdp-empty {
  color: var(--salt-muted);
  font-size: 0.12rem;
  margin: 16px 0 0;
}
@media (max-width: 1350px) {
  .sdp-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 1050px) {
  .sdp-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
