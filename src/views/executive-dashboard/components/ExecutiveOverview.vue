<script setup lang="ts">
import { computed } from "vue";

import {
  CheckCircleFilled,
  DatabaseFilled,
  FileTextFilled,
  FundFilled,
  PlayCircleFilled,
} from "@ant-design/icons-vue";
import type { Component } from "vue";

const props = defineProps<{ showStaticData: boolean }>();

import { formatAutoUnit, formatPercent, formatThousands } from "@/utils/format";

type OverviewKey =
  | "projectTotal"
  | "runningProjectTotal"
  | "dataTotal"
  | "completedDataTotal"
  | "completionRate"
  | "modelLabelRate";
type OverviewMetric = {
  key: OverviewKey;
  label: string;
  icon: Component;
  format: (value: number) => string;
};
type OverviewResponse = Record<OverviewKey, number>;

/** 经营概览 mock 指标；接入接口前仅用于指定账号静态展示。 */
const overviewResponse: OverviewResponse = {
  projectTotal: 4,
  runningProjectTotal: 0,
  dataTotal: 1576,
  completedDataTotal: 1280,
  completionRate: 0.81,
  modelLabelRate: 0.8,
};

const overviewMetrics: OverviewMetric[] = [
  {
    key: "projectTotal",
    label: "项目总数",
    icon: FundFilled,
    format: (value) => formatThousands(value, 0),
  },
  {
    key: "runningProjectTotal",
    label: "进行中项目",
    icon: PlayCircleFilled,
    format: (value) => formatThousands(value, 0),
  },
  {
    key: "dataTotal",
    label: "数据总量",
    icon: DatabaseFilled,
    format: (value) => formatAutoUnit(value, 0),
  },
  {
    key: "completedDataTotal",
    label: "已完成数据",
    icon: CheckCircleFilled,
    format: (value) => formatAutoUnit(value, 0),
  },
  {
    key: "completionRate",
    label: "整体完成率",
    icon: CheckCircleFilled,
    format: (value) => formatPercent(value, 0),
  },
  {
    key: "modelLabelRate",
    label: "模型标注占比",
    icon: FileTextFilled,
    format: (value) => formatPercent(value, 0),
  },
];

const overviewItems = computed(() =>
  overviewMetrics.map((metric) => ({
    ...metric,
    displayValue: metric.format(
      props.showStaticData ? overviewResponse[metric.key] : 0,
    ),
  })),
);
</script>

<template>
  <section class="executive-overview" aria-labelledby="overview-title">
    <div class="eo-heading">
      <h2 id="overview-title">经营概览</h2>
      <span>核心经营指标与项目生产规模</span>
    </div>
    <div class="eo-card">
      <div
        v-for="(item, index) in overviewItems"
        :key="item.key"
        class="eo-metric"
        :class="{ 'eo-metric--divided': index > 0 }"
      >
        <div class="eo-icon">
          <component :is="item.icon" />
        </div>
        <div>
          <div class="eo-label">{{ item.label }}</div>
          <div class="eo-value">{{ item.displayValue }}</div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="less">
.executive-overview {
  padding: 22px 24px 24px;
}
.eo-heading {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
}
.eo-heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}
.eo-heading span {
  color: var(--dm-text-3);
  font-size: 12px;
}
.eo-card {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  padding: 56px 28px;
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.eo-metric {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  min-width: 0;
}
.eo-metric--divided {
  border-left: 1px solid var(--dm-border-2);
}
.eo-icon {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border-radius: 50%;
  color: #1677ff;
  background: #edf5ff;
  font-size: 20px;
}
.eo-label {
  margin-bottom: 12px;
  color: var(--dm-text-1);
  font-size: 12px;
}
.eo-value {
  color: var(--dm-text);
  font-size: 22px;
  line-height: 1;
}
@media (max-width: 900px) {
  .executive-overview__card {
    grid-template-columns: repeat(2, 1fr);
    gap: 24px;
  }
  .executive-overview__metric.is-divided {
    border-left: 0;
  }
}
</style>
