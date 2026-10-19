<script setup lang="ts">
import { Button } from "ant-design-vue";
import { useRouter } from "vue-router";
import {
  DatabaseFilled,
  AppstoreFilled,
  ThunderboltFilled,
  RobotFilled,
  CheckCircleFilled,
} from "@ant-design/icons-vue";
import type { Metric } from "../types";
import { useText } from "../useText";
import { modulePath } from "../navigation";
defineProps<{ items: Metric[]; clickable?: boolean }>();
const router = useRouter();
const { tr } = useText();
const icons = [
  DatabaseFilled,
  AppstoreFilled,
  ThunderboltFilled,
  RobotFilled,
  CheckCircleFilled,
];
// 数字采用源原型 DIN 风格，其余文字使用宿主字体工具类。
const valueStyle = {
  fontFamily: '"DIN Alternate", "Arial Narrow", sans-serif',
  fontSize: "0.24rem",
  fontWeight: 700,
  color: "var(--dm-text)",
  lineHeight: "32px",
};
/** 只有总览指标导航到模块，子模块统计不制造无效按钮。 */
function open(item: Metric): void {
  if (item.path) void router.push(modulePath(item.path));
}
</script>
<template>
  <section
    class="metric-grid"
    :style="{ gridTemplateColumns: `repeat(${items.length},minmax(0,1fr))` }"
  >
    <component
      :is="clickable ? Button : 'div'"
      v-for="(item, index) in items"
      :key="item.label"
      type="text"
      class="metric-item"
      @click="open(item)"
    >
      <span class="metric-icon font-lg"
        ><component :is="icons[index % icons.length]"
      /></span>
      <div class="metric-content">
        <span class="font-xs">{{ tr(item.label) }}</span>
        <a-statistic
          :value="item.value"
          :precision="item.precision ?? 0"
          :value-style="valueStyle"
          ><template #suffix
            ><span v-if="item.suffix" class="font-xs metric-unit">{{
              item.suffix
            }}</span></template
          ></a-statistic
        >
        <small class="font-xs">{{ tr(item.detail) }}</small>
      </div>
    </component>
  </section>
</template>
<style scoped>
.metric-grid {
  display: grid;
}
.metric-item {
  position: relative;
  width: 100%;
  height: 148px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 18px 12px;
  border-radius: 0;
}
.metric-item:not(:last-child)::after {
  content: "";
  position: absolute;
  top: 50%;
  right: 0;
  width: 1px;
  height: 56px;
  background: var(--dm-border-2);
  transform: translateY(-50%);
}
.metric-icon {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  flex: none;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  border: 7px solid var(--dm-bg-layout);
  border-radius: 50%;
}
.metric-content {
  min-width: 0;
  text-align: left;
}
.metric-content > span {
  display: block;
  color: var(--dm-text-2);
  line-height: 20px;
}
.metric-content small {
  display: block;
  margin-top: 2px;
  color: var(--dm-text-3);
  line-height: 18px;
}
.metric-unit {
  color: var(--dm-text-3);
}
@media (max-width: 1200px) {
  .metric-item {
    gap: 8px;
    padding: 12px 6px;
  }
  .metric-content small {
    white-space: normal;
  }
}
</style>
