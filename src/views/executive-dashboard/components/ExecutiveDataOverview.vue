<script setup lang="ts">
import StatisticValue from "@/components/StatisticValue.vue";
import { vDrawBar } from "@/components/Charts/drawBar";
import { computed } from "vue";
import {
  ClockCircleFilled,
  TrophyFilled,
  UserOutlined,
} from "@ant-design/icons-vue";
import type { Component } from "vue";
import { formatAutoUnit, formatPercent } from "@/utils/format";
import ProductionTrendChart from "./ProductionTrendChart.vue";

const props = defineProps<{ showStaticData: boolean }>();

type MetricKey = "manualSavingRate" | "cycleReductionRate" | "modelTargetRate";
type Metric = {
  key: MetricKey;
  label: string;
  icon: Component;
  format: (value: number) => string;
};
/** SALT 效率 mock 指标，按业务约定保留一位小数百分比。 */
const response: Record<MetricKey, number> = {
  manualSavingRate: 0.628,
  cycleReductionRate: 0.562,
  modelTargetRate: 0.859,
};
const metrics: Metric[] = [
  {
    key: "manualSavingRate",
    label: "manualSavingRate",
    icon: UserOutlined,
    format: (v) => formatPercent(v, 1),
  },
  {
    key: "cycleReductionRate",
    label: "cycleReductionRate",
    icon: ClockCircleFilled,
    format: (v) => formatPercent(v, 1),
  },
  {
    key: "modelTargetRate",
    label: "modelTargetRate",
    icon: TrophyFilled,
    format: (v) => formatPercent(v, 1),
  },
];
const items = computed(() =>
  metrics.map((m) => ({
    ...m,
    label: `executiveDashboard.dataOverview.metrics.${m.label}`,
    displayValue: m.format(props.showStaticData ? response[m.key] : 0),
  })),
);
/** 全局数据生产构成 mock：人工最终量、模型最终量与剩余量。 */
const composition = { manual: 96, model: 1_200, pending: 200 };
const displayedComposition = computed(() =>
  props.showStaticData ? composition : { manual: 0, model: 0, pending: 0 },
);
const total = computed(
  () =>
    displayedComposition.value.manual +
    displayedComposition.value.model +
    displayedComposition.value.pending,
);
/** 格式化构成占比；无权限用户总量为 0 时避免出现 NaN。 */
const percent = (value: number) =>
  total.value === 0 ? "0.0%" : `${((value / total.value) * 100).toFixed(1)}%`;
</script>

<template>
  <section
    class="executive-data-overview"
    aria-labelledby="data-overview-title"
  >
    <div class="edo-heading">
      <h2 id="data-overview-title">
        {{ $t("executiveDashboard.dataOverview.title") }}
      </h2>
    </div>
    <div class="edo-salt edo-card">
      <h3>{{ $t("executiveDashboard.dataOverview.saltTitle") }}</h3>
      <div class="edo-metrics">
        <div
          v-for="(item, index) in items"
          :key="item.key"
          class="edo-metric"
          :class="{ 'edo-metric--divided': index > 0 }"
        >
          <div class="edo-icon statistic-card-icon">
            <component :is="item.icon" />
          </div>
          <div>
            <div class="edo-label statistic-card-title font-xs">
              {{ $t(item.label) }}
            </div>
            <div class="edo-value">
              <StatisticValue :value="item.displayValue" />
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="edo-grid">
      <div class="edo-card edo-composition">
        <div class="edo-composition-head">
          <h3>{{ $t("executiveDashboard.dataOverview.composition.title") }}</h3>
        </div>
        <div class="edo-composition-values">
          <div>
            <strong
              ><StatisticValue
                :value="formatAutoUnit(displayedComposition.manual, 0)"
            /></strong>
            <span class="statistic-card-title font-xs">{{
              $t("executiveDashboard.dataOverview.composition.manual")
            }}</span>
          </div>
          <div>
            <strong
              ><StatisticValue
                :value="formatAutoUnit(displayedComposition.model, 0)"
            /></strong>
            <span class="statistic-card-title font-xs">{{
              $t("executiveDashboard.dataOverview.composition.model")
            }}</span>
          </div>
        </div>
        <div class="edo-progress-label">
          <span>{{
            $t("executiveDashboard.dataOverview.composition.progress")
          }}</span
          ><span
            >{{ formatAutoUnit(total - displayedComposition.pending, 0) }} /
            {{ formatAutoUnit(total, 0) }}</span
          >
        </div>
        <div class="edo-progress">
          <div v-draw-bar class="chart-draw-bar">
            <i
              :style="{
                width: `${total ? (displayedComposition.manual / total) * 100 : 0}%`,
              }"
            /><i
              :style="{
                width: `${total ? (displayedComposition.model / total) * 100 : 0}%`,
              }"
            />
          </div>
        </div>
        <div class="edo-progress-legend">
          <span>{{ percent(displayedComposition.manual) }}</span
          ><span>{{ percent(displayedComposition.model) }}</span
          ><span>{{ percent(displayedComposition.pending) }}</span>
        </div>
      </div>
      <ProductionTrendChart
        class="edo-card"
        :show-static-data="showStaticData"
      />
    </div>
  </section>
</template>

<style scoped lang="less">
.executive-data-overview {
  padding: 22px 24px 24px;
}
.edo-heading {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
}
.edo-heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}
.edo-label,
.edo-composition-values > div > span,
.edo-progress-label,
.edo-progress-legend {
  color: var(--dm-text-2);
  font-size: 12px;
}
.edo-card {
  padding: 22px 24px;
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.edo-card h3 {
  margin: 0 0 24px;
  color: var(--dm-text);
  font-size: 16px;
}
.edo-composition-head {
  display: flex;
  align-items: baseline;
  gap: 12px;
}
.edo-composition-head h3 {
  margin-bottom: 0;
}
.edo-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  padding: 42px 0;
}
.edo-metric {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 16px;
}
.edo-metric--divided {
  border-left: 1px solid var(--dm-border-2);
}
.edo-icon {
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: #1677ff;
  background: #edf5ff;
  font-size: 20px;
}
.edo-label {
  margin-bottom: 10px;
  color: var(--dm-text-1);
}
.edo-value {
  color: var(--dm-text);
}
.edo-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  margin-top: 20px;
}
.edo-composition-values {
  display: flex;
  justify-content: space-between;
  margin: 70px 0 28px;
}
.edo-composition-values div {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.edo-composition-values strong {
  color: var(--dm-text);
}
.edo-progress-label,
.edo-progress-legend {
  display: flex;
  justify-content: space-between;
}
.edo-progress {
  display: flex;
  height: 16px;
  margin: 12px 0;
  overflow: hidden;
  border-radius: 3px;
  background: #d9e2ef;
}
.edo-progress i {
  display: block;
  background: #1677ff;
}
.edo-progress i + i {
  background: #2dbb83;
}
@media (max-width: 900px) {
  .edo-grid {
    grid-template-columns: 1fr;
  }
  .edo-metrics {
    gap: 20px;
  }
  .edo-metric--divided {
    border-left: 0;
  }
}
</style>
