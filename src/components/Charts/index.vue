<script setup lang="ts">
import type { EChartsOption } from "echarts";
import type { ChartEventHandlers } from "./types";
import { useEcharts } from "./use-echarts";

// 不声明 name，避免 eager 全局注册把全量 echarts 打进主包。

const props = defineProps<{
  /** ECharts 全量配置；引用变化后整份替换，不深度监听嵌套字段。 */
  option: EChartsOption;
  /** key 为已知 ECharts 事件名，value 为对应 payload 的 handler。 */
  events?: ChartEventHandlers;
}>();

const { containerRef, getInstance, resize } = useEcharts(
  () => props.option,
  () => props.events,
);

// 暴露实例与手动 resize，业务页不必再复制 Observer / dispose 逻辑。
defineExpose({ getInstance, resize });
</script>

<template>
  <div ref="containerRef" class="charts" />
</template>

<style scoped>
.charts {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
</style>
