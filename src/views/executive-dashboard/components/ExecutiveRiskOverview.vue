<script setup lang="ts">
import StatisticValue from "@/components/StatisticValue.vue";
import { computed } from "vue";
import {
  AlertFilled,
  CalendarFilled,
  ClockCircleFilled,
  FieldTimeOutlined,
} from "@ant-design/icons-vue";
import type { Component } from "vue";
import { formatThousands } from "@/utils/format";
const props = defineProps<{ showStaticData: boolean }>();
type Key = "risk" | "overdue" | "dueSoon" | "stale";
/** 风险与待办 mock 计数，接口接入前仅用于指定账号静态展示。 */
const response: Record<Key, number> = {
  risk: 0,
  overdue: 0,
  dueSoon: 1,
  stale: 1,
};
const metrics: { key: Key; icon: Component }[] = [
  { key: "risk", icon: AlertFilled },
  { key: "overdue", icon: CalendarFilled },
  { key: "dueSoon", icon: ClockCircleFilled },
  { key: "stale", icon: FieldTimeOutlined },
];
const items = computed(() =>
  metrics.map((item) => ({
    ...item,
    label: `executiveDashboard.riskOverview.metrics.${item.key}`,
    value: formatThousands(props.showStaticData ? response[item.key] : 0, 0),
  })),
);
</script>
<template>
  <section class="executive-risk-overview">
    <div class="ero-heading">
      <h2>{{ $t("executiveDashboard.riskOverview.title") }}</h2>
    </div>
    <div class="ero-card">
      <div
        v-for="(item, index) in items"
        :key="item.key"
        class="ero-metric"
        :class="{ 'ero-metric--divided': index > 0 }"
      >
        <div class="ero-icon statistic-card-icon">
          <component :is="item.icon" />
        </div>
        <div>
          <div class="ero-label statistic-card-title font-xs">
            {{ $t(item.label) }}
          </div>
          <div class="ero-value"><StatisticValue :value="item.value" /></div>
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped lang="less">
.executive-risk-overview {
  padding: 22px 24px 24px;
}
.ero-heading {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
}
.ero-heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}
.ero-label {
  color: var(--dm-text-2);
}
.ero-card {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  padding: 56px 28px;
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.ero-metric {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
}
.ero-metric--divided {
  border-left: 1px solid var(--dm-border-2);
}
.ero-icon {
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: #1677ff;
  background: #edf5ff;
  font-size: 20px;
}
.ero-label {
  color: var(--dm-text-1);
  margin-bottom: 12px;
}
.ero-value {
  color: var(--dm-text);
  line-height: 1;
}
@media (max-width: 900px) {
  .ero-card {
    grid-template-columns: repeat(2, 1fr);
    gap: 24px;
  }
  .ero-metric--divided {
    border-left: 0;
  }
}
</style>
