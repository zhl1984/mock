import type { EChartsOption } from "echarts";

/**
 * 图例名称包进富文本，供色块与文字垂直对齐。
 * 微软雅黑字形相对色块中线偏上，下移量写在图例 textStyle 的上内边距里。
 */
function formatCenteredLegendLabel(name: string): string {
  return `{name|${name}}`;
}

/** 全图共享的布局、图例、提示与动画默认值。 */
export const baseOption: EChartsOption = {
  grid: { left: 8, right: 8, top: 8, bottom: 8, containLabel: true },
  legend: {
    orient: "horizontal",
    icon: "circle",
    itemWidth: 10,
    itemHeight: 10,
    itemGap: 20,
    itemStyle: { borderWidth: 0 },
    // 右侧比 ECharts 默认的 5px 多 3px，与 grid.right 的 8px 对齐，避免图例文字超出 X 轴末端。
    padding: [5, 8, 5, 5],
    // 业务只改 textStyle.color 时，富文本 inherit 仍跟上主题色，padding 也不会被盖掉。
    formatter: formatCenteredLegendLabel,
    textStyle: {
      color: "#667085",
      fontSize: 12,
      rich: {
        name: {
          // 约下移 1.5px，抵消字形偏上，使色块中线与文字中线对齐。
          padding: [3, 0, 0, 0],
          color: "inherit",
        },
      },
    },
  },
  tooltip: {
    backgroundColor: "rgb(0 0 0 / 65%)",
    borderWidth: 0,
    textStyle: { color: "#fff" },
  },
  animation: false,
};

/**
 * 数值轴最大值。
 * 数据全为 0 或没有有效数值时固定为 5，默认 5 段刻度会画出 0 到 5 共 6 条横向分割线。
 * 存在正数时返回 null。ECharts 把 null 当成自动最大值，避免把有数据的图压在 5 以内。
 * 业务若传入数字 max，会覆盖本函数。
 */
function resolveValueAxisMax(extent: {
  min: number;
  max: number;
}): number | null {
  // 空序列的最大值不是有限数，全 0 时最大值为 0，这两种都要拉开刻度。
  if (!Number.isFinite(extent.max) || extent.max <= 0) {
    return 5;
  }
  return null;
}

/** 直角坐标系折线 / 柱状图共用的坐标轴样式，由 line / bar 默认配置展开。 */
export const axisOption: EChartsOption = {
  xAxis: {
    type: "category",
    axisTick: { show: false },
    axisLabel: { color: "#bfbfbf", fontSize: 12 },
    axisLine: { lineStyle: { color: "#d9d9d9" } },
  },
  yAxis: {
    type: "value",
    axisTick: { show: false },
    axisLabel: { color: "#bfbfbf", fontSize: 12 },
    axisLine: { show: false },
    splitLine: { lineStyle: { type: "dashed" } },
    // 全 0 时给出 6 条横线；有正数时函数返回 null，刻度仍由 ECharts 自动计算。
    // 官方函数返回类型未包含 null，其注释约定 null 表示自动最大值，运行时仍返回 null。
    max: resolveValueAxisMax as (extent: {
      min: number;
      max: number;
    }) => number,
  },
};
