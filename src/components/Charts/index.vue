<script setup lang="ts">
import { computed } from "vue";
import type { EChartsOption } from "echarts";
import type { ChartEventHandlers } from "./types";
import { mergeChartOption } from "./common-option";
import { useEcharts } from "./use-echarts";

// 不声明 name，避免 eager 全局注册把全量 echarts 打进主包。

const props = defineProps<{
  /** 业务 ECharts 配置；会与公共默认配置按 series 类型 merge，引用变化后整份替换。 */
  option: EChartsOption;
  /** key 为已知 ECharts 事件名，value 为对应 payload 的 handler。 */
  events?: ChartEventHandlers;
}>();

/** 按 base → 图表类型默认 → 业务 option 合并，供实例整份 setOption。 */
const mergedOption = computed(() => mergeChartOption(props.option));

const { containerRef, getInstance, resize } = useEcharts(
  mergedOption,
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
