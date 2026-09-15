import type { EChartsOption, LineSeriesOption } from "echarts";
import { axisOption } from "./base";

/** 折线图顶层默认：坐标轴 + axis tooltip。 */
export const lineOption: EChartsOption = {
  tooltip: {
    trigger: "axis",
  },
  ...axisOption,
};

/** 折线默认线宽；按条 merge，业务可覆盖 color 等其余 lineStyle。 */
export const lineSeriesOption: LineSeriesOption = {
  lineStyle: { width: 2 },
};
