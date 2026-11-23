import type { BarSeriesOption, EChartsOption } from "echarts";
import { axisOption } from "./base";

/** 柱状图顶层默认：坐标轴 + axis tooltip。 */
export const barOption: EChartsOption = {
  tooltip: {
    trigger: "axis",
  },
  ...axisOption,
};

/**
 * 柱状系列默认宽度和零值占位高度。
 * 按条 merge，避免 lodash 只改 series[0]。
 * 数值为 0 或按比例不足 1px 时仍画出 1px，避免柱在坐标轴上消失。
 */
export const barSeriesOption: BarSeriesOption = {
  barWidth: 28,
  barMinHeight: 1,
  itemStyle: { borderRadius: [4, 4, 0, 0] },
};
