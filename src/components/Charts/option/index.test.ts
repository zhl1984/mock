import { describe, expect, it } from "vitest";
import type { EChartsOption } from "echarts";

import { mergeChartOption } from "./index";

describe("mergeChartOption", () => {
  it("merges bar axis defaults and keeps business overrides", () => {
    const option: EChartsOption = {
      grid: { top: 28 },
      series: [{ type: "bar", data: [1] }],
    };
    const merged = mergeChartOption(option);

    expect(merged.animation).toBe(false);
    expect(merged.grid).toMatchObject({
      left: 8,
      right: 8,
      top: 28,
      bottom: 8,
      containLabel: true,
    });
    expect(merged.xAxis).toMatchObject({
      type: "category",
      axisTick: { show: false },
    });
    expect(merged.series).toEqual([
      {
        type: "bar",
        data: [1],
        barWidth: 28,
        barMinHeight: 1,
        itemStyle: { borderRadius: [4, 4, 0, 0] },
      },
    ]);
  });

  it("applies cartesian defaults for the first series type in mixed charts", () => {
    const merged = mergeChartOption({
      series: [
        { type: "line", data: [1] },
        { type: "bar", data: [2] },
      ],
    });

    expect(merged.yAxis).toMatchObject({
      type: "value",
      axisLine: { show: false },
    });
  });

  it("uses six horizontal ticks when every bar value is zero", () => {
    // 进度分布全 0 时不能把纵轴收成一条横线，同时不能限制已有正数的刻度。
    const merged = mergeChartOption({
      yAxis: { min: 0, minInterval: 1 },
      series: [{ type: "bar", data: [0, 0, 0, 0] }],
    });
    const yAxis = merged.yAxis;
    const axis = Array.isArray(yAxis) ? yAxis[0] : yAxis;
    const resolveMax = axis?.max;

    expect(typeof resolveMax).toBe("function");
    const readMax = resolveMax as (extent: {
      min: number;
      max: number;
    }) => number | null;
    expect(readMax({ min: 0, max: 0 })).toBe(5);
    expect(readMax({ min: 0, max: 8 })).toBeNull();
  });

  it("lets a business y-axis max replace the empty-axis fallback", () => {
    const merged = mergeChartOption({
      yAxis: { min: 0, max: 18, interval: 3 },
      series: [{ type: "bar", data: [0] }],
    });
    const yAxis = merged.yAxis;
    const axis = Array.isArray(yAxis) ? yAxis[0] : yAxis;

    expect(axis?.max).toBe(18);
  });

  it("overrides axis tooltip for pie charts", () => {
    const merged = mergeChartOption({
      series: [{ type: "pie", data: [{ value: 1, name: "a" }] }],
    });

    expect(merged.tooltip).toMatchObject({
      trigger: "item",
      backgroundColor: "rgb(0 0 0 / 65%)",
    });
    expect(merged.xAxis).toBeUndefined();
    expect(merged.series).toEqual([
      {
        type: "pie",
        data: [{ value: 1, name: "a" }],
        radius: ["60%", "80%"],
        center: ["50%", "50%"],
        avoidLabelOverlap: false,
        silent: false,
        labelLine: { show: false },
        emphasis: {
          scale: false,
          label: { show: true },
        },
        label: {
          show: true,
          position: "center",
          rich: {
            total: {
              fontSize: 24,
              fontWeight: 600,
              color: "rgb(0 0 0 / 88%)",
              lineHeight: 32,
            },
            caption: {
              fontSize: 12,
              color: "#98a2b3",
              lineHeight: 20,
            },
          },
        },
      },
    ]);
  });

  it("lets business pie label formatter merge onto default label styles", () => {
    const merged = mergeChartOption({
      series: [
        {
          type: "pie",
          data: [{ value: 1, name: "a" }],
          label: { formatter: "{b}" },
        },
      ],
    });
    const series = merged.series;
    const item = Array.isArray(series) ? series[0] : series;

    expect(item).toMatchObject({
      label: {
        show: true,
        position: "center",
        formatter: "{b}",
      },
    });
  });

  it("lets business tooltip override pie defaults", () => {
    const merged = mergeChartOption({
      tooltip: { trigger: "none" },
      series: [{ type: "pie", data: [{ value: 1, name: "a" }] }],
    });

    expect(merged.tooltip).toMatchObject({ trigger: "none" });
  });

  it("skips chart-specific option when series is missing", () => {
    const merged = mergeChartOption({
      legend: { left: 0 },
    });

    expect(merged.legend).toMatchObject({
      left: 0,
      icon: "circle",
      textStyle: {
        rich: { name: { padding: [3, 0, 0, 0], color: "inherit" } },
      },
    });
    const legend = merged.legend;
    const formatter =
      legend && !Array.isArray(legend) ? legend.formatter : undefined;
    expect(typeof formatter).toBe("function");
    expect((formatter as (name: string) => string)("标注样本")).toBe(
      "{name|标注样本}",
    );
    expect(merged.xAxis).toBeUndefined();
    expect(merged.tooltip).toMatchObject({
      backgroundColor: "rgb(0 0 0 / 65%)",
    });
  });

  it("skips chart-specific option for unregistered series types", () => {
    const merged = mergeChartOption({
      series: [{ type: "scatter", data: [[0, 1]] }],
    });

    expect(merged.xAxis).toBeUndefined();
    expect(merged.animation).toBe(false);
    expect(merged.series).toEqual([{ type: "scatter", data: [[0, 1]] }]);
  });

  it("keeps legend color overrides and the shared vertical alignment on bar charts", () => {
    // 工作概览是柱状图，只改颜色时不能丢掉公共图例的垂直居中。
    const merged = mergeChartOption({
      legend: { textStyle: { color: "#111111", fontSize: 12 } },
      series: [{ type: "bar", data: [1] }],
    });

    expect(merged.legend).toMatchObject({
      textStyle: {
        color: "#111111",
        fontSize: 12,
        rich: { name: { padding: [3, 0, 0, 0], color: "inherit" } },
      },
      padding: [5, 8, 5, 5],
    });
  });

  it("keeps the shared right inset when a page only clears the top legend padding", () => {
    // 工作概览只去掉上内边距。右侧 8px 要留下来，图例才和 X 轴末端对齐。
    const merged = mergeChartOption({
      legend: { padding: [0] },
      series: [{ type: "bar", data: [1] }],
    });

    expect(merged.legend).toMatchObject({ padding: [0, 8, 5, 5] });
  });

  it("does not add a legend when the business option omits it", () => {
    // 未传 legend 时仍不渲染默认图例，避免饼图和空配置突然出现图例。
    const merged = mergeChartOption({
      series: [{ type: "bar", data: [1] }],
    });

    expect(merged.legend).toBeUndefined();
  });

  it("applies barWidth to every bar series so stacked columns share the default", () => {
    const merged = mergeChartOption({
      series: [
        { type: "bar", data: [1] },
        { type: "bar", data: [2] },
      ],
    });

    expect(merged.series).toEqual([
      {
        type: "bar",
        data: [1],
        barWidth: 28,
        barMinHeight: 1,
        itemStyle: { borderRadius: [4, 4, 0, 0] },
      },
      {
        type: "bar",
        data: [2],
        barWidth: 28,
        barMinHeight: 1,
        itemStyle: { borderRadius: [4, 4, 0, 0] },
      },
    ]);
  });

  it("applies line series defaults and keeps business lineStyle color", () => {
    const merged = mergeChartOption({
      series: [{ type: "line", data: [1], lineStyle: { color: "#1677ff" } }],
    });

    expect(merged.series).toEqual([
      {
        type: "line",
        data: [1],
        symbolSize: 8,
        lineStyle: { color: "#1677ff", width: 2 },
        itemStyle: { color: "#2f66d8" },
      },
    ]);
  });

  it("lets business series fields override chart-specific series defaults", () => {
    const merged = mergeChartOption({
      series: [
        {
          type: "bar",
          data: [0],
          barWidth: 16,
          barMinHeight: 0,
          itemStyle: { borderRadius: 0 },
        },
      ],
    });

    expect(merged.series).toEqual([
      {
        type: "bar",
        data: [0],
        barWidth: 16,
        barMinHeight: 0,
        itemStyle: { borderRadius: 0 },
      },
    ]);
  });

  it("does not mutate the source business option", () => {
    const option: EChartsOption = {
      grid: { top: 12 },
      series: [{ type: "line", data: [1] }],
    };
    const merged = mergeChartOption(option);

    expect(option.grid).toEqual({ top: 12 });
    expect(option.xAxis).toBeUndefined();
    expect(merged.xAxis).toBeDefined();
    expect(merged).not.toBe(option);
  });
});
