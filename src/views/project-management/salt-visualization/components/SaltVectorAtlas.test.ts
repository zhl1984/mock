import { createApp, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EChartsOption } from "echarts";
import { i18n } from "@/locales";
import { getSaltVisualizationApi } from "@/api/salt-visualization";
import Atlas from "./SaltVectorAtlas.vue";

const mocks = vi.hoisted(() => ({
  initial: vi.fn(),
  update: vi.fn(),
  dispatch: vi.fn(),
}));

vi.mock("@/components/Charts/useEcharts", () => ({
  useEcharts: (option: EChartsOption) => {
    mocks.initial(option);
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
  vi.unstubAllEnvs();
});

describe("SALT 向量画布", () => {
  it("按项目分类绘制聚类散点并提供恢复视图操作", async () => {
    vi.stubEnv("DEV", true);
    const data = await getSaltVisualizationApi("PJ202609230001");
    if (!data) throw new Error("Expected mock data");
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(Atlas, { data, projectName: "医学影像项目" });
    app.use(i18n).mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };

    expect(
      container.querySelector<HTMLElement>(".vector-atlas")?.style.fontSize,
    ).toBe("14px");

    const option = mocks.initial.mock.calls[0]?.[0] as EChartsOption;
    const series = option.series as Array<{
      name: string;
      type: string;
      data: unknown[];
    }>;
    expect(series.map((item) => item.name)).toEqual(
      data.categories.map((item) => item.name),
    );
    expect(series.every((item) => item.type === "scatter")).toBe(true);
    expect(series.reduce((total, item) => total + item.data.length, 0)).toBe(
      1200,
    );

    const reset = container.querySelector<HTMLButtonElement>(
      '[aria-label="恢复视图"]',
    );
    expect(reset).toBeTruthy();
    reset?.click();
    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: "dataZoom",
      start: 0,
      end: 100,
    });
  });
});
