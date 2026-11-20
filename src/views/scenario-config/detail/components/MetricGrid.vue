<script setup lang="ts">
import { Button } from "ant-design-vue";
import {
  DatabaseFilled,
  AppstoreFilled,
  ThunderboltFilled,
  RobotFilled,
  CheckCircleFilled,
} from "@ant-design/icons-vue";
import type { Metric, ModuleKey } from "@/api/scenario-workbench/types";
import StatisticValue from "@/components/StatisticValue.vue";
import { formatThousands } from "@/utils/format";
import { useText } from "../useText";
withDefaults(
  defineProps<{
    items: Metric[];
    clickable?: boolean;
    showDetails?: boolean;
  }>(),
  { clickable: false, showDetails: true },
);
const emit = defineEmits<{ navigate: [key: ModuleKey] }>();
const { tr } = useText();
const icons = [
  DatabaseFilled,
  AppstoreFilled,
  ThunderboltFilled,
  RobotFilled,
  CheckCircleFilled,
];
/** 只有总览指标导航到模块，子模块统计不制造无效按钮。 */
function open(item: Metric): void {
  if (item.path) emit("navigate", item.path);
}
</script>
<template>
  <section
    class="workbench-metric-grid"
    :style="{ gridTemplateColumns: `repeat(${items.length},minmax(0,1fr))` }"
  >
    <component
      :is="clickable ? Button : 'div'"
      v-for="(item, index) in items"
      :key="item.label"
      type="text"
      class="wmg-item"
      @click="open(item)"
    >
      <span class="wmg-icon statistic-card-icon font-xl"
        ><component :is="icons[index % icons.length]"
      /></span>
      <div class="wmg-content">
        <span class="wmg-label statistic-card-title font-xs">{{
          tr(item.label)
        }}</span>
        <a-statistic
          class="wmg-statistic"
          :value="item.value"
          :precision="item.precision ?? 0"
        >
          <template #formatter>
            <StatisticValue
              :value="formatThousands(item.value, item.precision ?? 0)"
              :unit="item.suffix"
            />
          </template>
        </a-statistic>
        <small v-if="showDetails" class="font-xs">{{ tr(item.detail) }}</small>
      </div>
    </component>
  </section>
</template>
<style scoped>
.workbench-metric-grid {
  display: grid;
}
.wmg-item {
  position: relative;
  width: 100%;
  min-height: 136px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 20px 12px;
  border-radius: 0;
}
.wmg-item:not(:last-child)::after {
  content: "";
  position: absolute;
  top: 50%;
  right: 0;
  width: 1px;
  height: 56px;
  background: var(--dm-border-2);
  transform: translateY(-50%);
}
.wmg-icon {
  display: grid;
  place-items: center;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  border-radius: 50%;
}
.wmg-content {
  min-width: 0;
  text-align: left;
}
.wmg-label {
  display: block;
  color: var(--dm-text-2);
  line-height: 20px;
  margin-bottom: 12px;
}
.wmg-content small {
  display: block;
  margin-top: 2px;
  color: var(--dm-text-3);
  line-height: 18px;
}
/* 数值内容由公共组件展示，Ant Design 容器沿用同一字体及常规字重。 */
.wmg-statistic :deep(.ant-statistic-content) {
  font-family: var(--dm-font-family);
  font-weight: 400;
  line-height: 24px;
}
@media (max-width: 1200px) {
  .wmg-item {
    gap: 8px;
    padding: 12px 6px;
  }
  .wmg-content small {
    white-space: normal;
  }
}
</style>

<style scoped>
@media (max-width: 900px) {
  .workbench-metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  }
  .wmg-item {
    justify-content: flex-start;
  }
}
@media (max-width: 540px) {
  .workbench-metric-grid {
    grid-template-columns: minmax(0, 1fr) !important;
  }
  .wmg-item::after {
    display: none;
  }
}
</style>
