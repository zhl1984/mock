<script setup lang="ts">
import StatisticValue from "@/components/StatisticValue.vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  AuditOutlined,
  CheckSquareFilled,
  ClockCircleFilled,
  FileTextFilled,
  SafetyCertificateFilled,
  TagsFilled,
} from "@ant-design/icons-vue";
import type { Component } from "vue";

import { formatThousands } from "@/utils/format";
import CalculationRuleHint from "@/views/executive-dashboard/components/CalculationRuleHint.vue";
import type { WorkOverviewPeriod } from "../types";

type PerformanceKey =
  | "annotationSamples"
  | "annotationResults"
  | "annotationDuration"
  | "qualitySamples"
  | "qualityResults"
  | "qualityDuration";

type PerformanceMetric = {
  key: PerformanceKey;
  icon: Component;
  valueFormatter: (value: number) => string;
};

const props = defineProps<{ period: WorkOverviewPeriod }>();
const { t } = useI18n();

/** 将分钟值转换为便于读取的小时与分钟组合。 */
function formatDuration(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return t("workOverview.performance.durationValue", { hours, minutes });
}

// 指标定义保持稳定，统计周期仅切换对应的 Mock 数值。
const metrics: PerformanceMetric[] = [
  {
    key: "annotationSamples",
    icon: FileTextFilled,
    valueFormatter: (value) => formatThousands(value, 0),
  },
  {
    key: "annotationResults",
    icon: TagsFilled,
    valueFormatter: (value) => formatThousands(value, 0),
  },
  {
    key: "annotationDuration",
    icon: ClockCircleFilled,
    valueFormatter: formatDuration,
  },
  {
    key: "qualitySamples",
    icon: CheckSquareFilled,
    valueFormatter: (value) => formatThousands(value, 0),
  },
  {
    key: "qualityResults",
    icon: SafetyCertificateFilled,
    valueFormatter: (value) => formatThousands(value, 0),
  },
  {
    key: "qualityDuration",
    icon: AuditOutlined,
    valueFormatter: formatDuration,
  },
];

// 设计阶段使用固定周期数据验证切换效果，接入接口后替换此数据源。
const mockValues: Record<WorkOverviewPeriod, Record<PerformanceKey, number>> = {
  today: {
    annotationSamples: 86,
    qualitySamples: 58,
    annotationResults: 156,
    qualityResults: 92,
    annotationDuration: 365,
    qualityDuration: 248,
  },
  "7d": {
    annotationSamples: 536,
    qualitySamples: 374,
    annotationResults: 986,
    qualityResults: 658,
    annotationDuration: 2355,
    qualityDuration: 1680,
  },
  "30d": {
    annotationSamples: 1820,
    qualitySamples: 1246,
    annotationResults: 3286,
    qualityResults: 2158,
    annotationDuration: 4875,
    qualityDuration: 3260,
  },
};

/** 统一生成本地化后的指标名称、计算规则和展示值。 */
const performanceItems = computed(() =>
  metrics.map((metric) => ({
    ...metric,
    label: t(`workOverview.performance.metrics.${metric.key}`),
    rule: t(`workOverview.performance.rules.${metric.key}`),
    displayValue: metric.valueFormatter(mockValues[props.period][metric.key]),
  })),
);
</script>

<template>
  <section class="my-performance-overview" aria-labelledby="performance-title">
    <div class="mpo-heading">
      <h2 id="performance-title">{{ $t("workOverview.performance.title") }}</h2>
      <span>{{ $t("workOverview.performance.description") }}</span>
    </div>
    <div class="mpo-card">
      <div
        v-for="(item, index) in performanceItems"
        :key="item.key"
        class="mpo-metric"
        :class="{ 'mpo-metric--divided': index % 3 !== 0 }"
      >
        <div class="mpo-icon statistic-card-icon">
          <component :is="item.icon" />
        </div>
        <div class="mpo-content">
          <div class="mpo-label statistic-card-title font-xs">
            <span>{{ item.label }}</span>
            <CalculationRuleHint :rule="item.rule" />
          </div>
          <div class="mpo-value">
            <StatisticValue :value="item.displayValue" />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="less">
.my-performance-overview {
  box-sizing: border-box;
  display: flex;
  height: 300px;
  min-height: 300px;
  flex-direction: column;
  padding: 22px 24px 24px;
}

.mpo-heading {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
}

.mpo-heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}

.mpo-heading span {
  color: var(--dm-text-3);
  font-size: 12px;
}

.mpo-card {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  row-gap: 24px;
  flex: 1;
  min-height: 0;
  padding: 28px;
  border-radius: 6px;
  background: var(--dm-bg-container);
}

.mpo-metric {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: center;
  gap: 16px;
}

.mpo-metric--divided {
  border-left: 1px solid var(--dm-border-2);
}

.mpo-icon {
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: #1677ff;
  background: #edf5ff;
  font-size: 20px;
}

.mpo-content {
  min-width: 0;
}

.mpo-label {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 12px;
  color: var(--dm-text-1);
  white-space: nowrap;
}

.mpo-value {
  color: var(--dm-text);
  line-height: 1;
  white-space: nowrap;
}

@media (max-width: 900px) {
  .mpo-card {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 32px 0;
  }

  .mpo-metric:nth-child(odd) {
    border-left: 0;
  }
}

@media (max-width: 560px) {
  .my-performance-overview {
    height: auto;
    min-height: 0;
    padding-inline: 16px;
  }

  .mpo-card {
    grid-template-columns: 1fr;
    gap: 24px;
    padding: 32px 24px;
  }

  .mpo-metric {
    justify-content: flex-start;
  }

  .mpo-metric--divided {
    border-left: 0;
  }
}
</style>
