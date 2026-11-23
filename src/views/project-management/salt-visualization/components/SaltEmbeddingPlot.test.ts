import { createApp, nextTick, ref, watch, type Ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as echarts from "echarts";
import type { EChartsOption } from "echarts";
import { i18n } from "@/locales";
import { getSaltVisualizationApi } from "@/api/salt-visualization";
import Plot from "./SaltEmbeddingPlot.vue";

const mocks = vi.hoisted(() => ({
  initial: vi.fn(),
  update: vi.fn(),
  dispatch: vi.fn(),
}));
vi.mock("@/components/Charts/useEcharts", () => ({
  useEcharts: (
    option: Ref<EChartsOption>,
    _events: unknown,
    settings: { updateOptions: unknown },
  ) => {
    mocks.initial(option.value);
    watch(option, (value) => mocks.update(value, settings.updateOptions));
    return {
      containerRef: ref(),
      getInstance: () => ({
        setOption: mocks.update,
        dispatchAction: mocks.dispatch,
      }),
    };
  },
}));
let dispose = () => {};
afterEach(() => {
  dispose();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("SALT 投影图", () => {
  it("初始和末轮可经真实 ECharts 渲染，更新保留缩放并新增覆盖圆域", async () => {
    // SSR 测试只校验几何与数据更新；jsdom 无字体画布，使用确定性文字宽度。
    echarts.setPlatformAPI({
      measureText: (text) => ({ width: text.length * 7 }),
    });
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const data = await getSaltVisualizationApi("render-test");
    if (!data) throw new Error("Expected mock data");
    const activeRound = ref(data.rounds[0]!);
    const app = createApp({
      components: { Plot },
      setup: () => ({ data, activeRound }),
      template: '<Plot :data="data" :round="activeRound" />',
    });
    app.use(i18n).mount(document.createElement("div"));
    const chart = echarts.init(null, undefined, {
      renderer: "svg",
      ssr: true,
      width: 1000,
      height: 400,
    });
    dispose = () => {
      app.unmount();
      chart.dispose();
    };
    const initial = mocks.initial.mock.calls[0]?.[0] as EChartsOption;
    chart.setOption({ ...initial, animation: false });
    const firstFrame = chart.renderToSVGString();
    expect(firstFrame).toContain("<svg");
    expect(
      chart
        .getZr()
        .storage.getDisplayList()
        .filter((item) => item.type === "ellipse"),
    ).toHaveLength(4);
    chart.dispatchAction({
      type: "dataZoom",
      dataZoomId: "x",
      start: 20,
      end: 80,
    });
    activeRound.value = data.rounds[3]!;
    await nextTick();
    const update = mocks.update.mock.calls.at(-1)?.[0] as EChartsOption;
    expect(mocks.update.mock.calls.at(-1)?.[1]).toEqual({
      replaceMerge: ["series"],
    });
    chart.setOption({ ...update, animation: false });
    const zoom = chart.getOption().dataZoom as Array<{
      id: string;
      start: number;
      end: number;
    }>;
    expect(zoom.find((item) => item.id === "x")).toMatchObject({
      start: 20,
      end: 80,
    });
    expect(
      chart
        .getZr()
        .storage.getDisplayList(true)
        .filter((item) => item.type === "ellipse"),
    ).toHaveLength(64);
  });
});
