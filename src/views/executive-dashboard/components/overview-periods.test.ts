import { createApp, h, nextTick, ref } from "vue";
import type { Component } from "vue";
import type { EChartsOption } from "echarts";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import ProductionTrendChart from "./ProductionTrendChart.vue";
import PersonnelOverview from "@/views/project-overview/components/PersonnelOverview.vue";
import type { OverviewPeriod } from "@/views/project-overview/personnel-statistics";

vi.mock("@/components/Charts/index.vue", async () => {
  const { h } = await import("vue");
  /** 接收真实组件声明的props，包含模板中以连字符传入的空态开关。 */
  function ChartMock(props: { option: EChartsOption; showEmpty?: boolean }) {
    return h(
      "output",
      JSON.stringify({ ...props.option, empty: props.showEmpty }),
    );
  }
  ChartMock.props = {
    option: { type: Object, required: true },
    showEmpty: Boolean,
  };
  return {
    // 观察业务传给图表的实际配置，无需在jsdom启动Canvas。
    default: ChartMock,
  };
});

let cleanup = () => {};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 20, 10, 30));
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** 统一挂载真实图表业务组件，并释放测试DOM与应用实例。 */
function mountChart(
  component: Component,
  props: Record<string, unknown> = {},
): HTMLElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(component, props);
  app.use(i18n).use(Antd).mount(container);
  cleanup = () => {
    app.unmount();
    container.remove();
  };
  return container;
}

/** 通过渲染适配器读取坐标轴与序列，校验真实周期切换后的图表输入。 */
function readCharts(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll("output"),
    (output) =>
      JSON.parse(output.textContent ?? "{}") as {
        xAxis: { data: string[] };
        series: Array<{ data: number[] }>;
        empty?: boolean;
      },
  );
}

describe("概览图表周期交互", () => {
  it("生产趋势按日、周、月切换后分别呈现6、7、30个柱位", async () => {
    const container = mountChart(ProductionTrendChart, {
      showStaticData: true,
    });
    await nextTick();
    expect(readCharts(container)[0]?.xAxis.data).toHaveLength(6);
    for (const [label, count] of [
      ["按周", 7],
      ["按月", 30],
      ["按日", 6],
    ] as const) {
      const button = Array.from(
        container.querySelectorAll<HTMLElement>(".ant-segmented-item"),
      ).find((item) => item.textContent?.trim() === label);
      expect(button).toBeDefined();
      button?.click();
      await nextTick();
      const chart = readCharts(container)[0];
      expect(chart?.xAxis.data).toHaveLength(count);
      expect(
        chart?.series.every((series) => series.data.length === count),
      ).toBe(true);
    }
  });

  it("无样例权限仍展示空态，不因新周期生成非零数据", async () => {
    const container = mountChart(ProductionTrendChart, {
      showStaticData: false,
    });
    await nextTick();
    expect(readCharts(container)[0]?.empty).toBe(true);
    expect(readCharts(container)[0]?.xAxis.data).toEqual([]);
  });

  it("人员两图跟随周期变化，并使用相同日期范围", async () => {
    const period = ref<OverviewPeriod>("7d");
    const container = mountChart(() =>
      h(PersonnelOverview, { period: period.value }),
    );
    for (const [value, count] of [
      ["7d", 7],
      ["today", 1],
      ["30d", 30],
    ] as const) {
      period.value = value;
      await nextTick();
      const charts = readCharts(container);
      expect(charts).toHaveLength(2);
      expect(charts[0]?.xAxis.data).toEqual(charts[1]?.xAxis.data);
      expect(
        charts.every(
          (chart) =>
            chart.xAxis.data.length === count &&
            chart.series[0]?.data.length === count,
        ),
      ).toBe(true);
      expect(charts[0]?.xAxis.data.at(-1)).toBe("2026-11-20");
    }
  });
});
