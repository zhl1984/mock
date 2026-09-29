import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProjectIteration } from "@/api/project";
import { i18n } from "@/locales";
import ModelIterationPanel from "./ModelIterationPanel.vue";

vi.mock("@/components/Charts/index.vue", async () => {
  const { h } = await import("vue");
  return {
    default: {
      props: { option: { type: Object, required: true } },
      setup: () => () => h("div", { class: "chart-stub" }),
    },
  };
});

function makeIterations(total: number): ProjectIteration[] {
  return Array.from({ length: total }, (_, index) => {
    const roundNo = index + 1;
    return {
      iterationId: roundNo,
      projectCode: "PJ202609230001",
      runId: 1000 + roundNo,
      roundNo,
      modelId: 2000 + roundNo,
      modelVersionNo: `v${roundNo}.0.0`,
      nextModelVersionNo: `v${roundNo + 1}.0.0`,
      status: "COMPLETED",
      accuracy: 60 + roundNo,
      accuracyDelta: roundNo === 1 ? null : 1,
      stopReason: null,
      manualCount: 1,
      preLabelCount: 9,
    };
  });
}

let dispose = () => {};
afterEach(() => dispose());

function mountPanel(total: number): HTMLElement {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(ModelIterationPanel, {
    iterations: makeIterations(total),
    pageSize: 10,
  });
  app.use(i18n).use(Antd);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  return container;
}

describe("ModelIterationPanel", () => {
  it("轮次数量恰好为一页时仍显示分页控件", async () => {
    const container = mountPanel(10);
    await nextTick();

    expect(container.textContent).toContain("SALT 自主学习记录");
    expect(container.textContent).not.toContain("SALT 自主学习概览");
    expect(container.querySelector(".mip-pagination")).not.toBeNull();
    expect(
      container.querySelectorAll(".mip-table .mip-row:not(.mip-head)"),
    ).toHaveLength(10);
  });

  it("轮次超过每页数量时分页展示列表", async () => {
    const container = mountPanel(12);
    await nextTick();

    const tableRows = () =>
      container.querySelectorAll(".mip-table .mip-row:not(.mip-head)");
    expect(tableRows()).toHaveLength(10);
    expect(container.textContent).toContain("第 1 轮");
    expect(container.textContent).toContain("第 10 轮");
    expect(container.textContent).not.toContain("第 11 轮");
    expect(container.querySelector(".mip-pagination")).not.toBeNull();
    expect(container.textContent).toContain("第 1-10 条，共 12 条");
    expect(
      container.querySelector(".ant-pagination-options-size-changer"),
    ).not.toBeNull();
    expect(container.querySelector(".ant-pagination-mini")).toBeNull();

    const secondPage = container.querySelector<HTMLElement>(
      ".ant-pagination-item-2 a",
    );
    expect(secondPage).not.toBeNull();
    secondPage?.click();
    await nextTick();

    expect(tableRows()).toHaveLength(2);
    expect(container.textContent).not.toContain("第 1 轮");
    expect(container.textContent).toContain("第 11 轮");
    expect(container.textContent).toContain("第 12 轮");
    expect(container.textContent).toContain("108");
  });
});
