import { createApp, h, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { ModelConfigRecord } from "@/api/model-config";
import { mapModelRecord } from "../model-record";
import ModelListPanel from "./ModelListPanel.vue";

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("模型列表自迭代状态", () => {
  it("支持能力不产生第三种状态，四种组合仅按开启值展示开启或关闭", async () => {
    const base: ModelConfigRecord = {
      accuracy: null,
      apiEndpoint: "https://model.example/predict",
      apiProtocol: "HTTP_JSON",
      createdAt: "2026-10-20T08:00:00Z",
      createdBy: 1,
      latestVersionId: 1,
      labels: [],
      modelDesc: null,
      modelId: 1,
      modelName: "测试模型",
      selfIterationEnabled: false,
      selfIterationSupported: true,
      status: "ENABLED",
      updatedAt: "2026-10-20T08:00:00Z",
      updatedBy: 1,
      versionNo: "v1",
    };
    const combinations = [
      { selfIterationSupported: true, selfIterationEnabled: true },
      { selfIterationSupported: true, selfIterationEnabled: false },
      { selfIterationSupported: false, selfIterationEnabled: true },
      { selfIterationSupported: false, selfIterationEnabled: false },
    ];
    const models = combinations.map((flags, index) =>
      mapModelRecord({ ...base, ...flags, modelId: index + 1 }),
    );
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp({
      render: () =>
        h(ModelListPanel, {
          models,
          pageNo: 1,
          pageSize: 10,
          total: 4,
        }),
    });
    app.use(i18n).use(Antd).mount(container);
    try {
      await nextTick();
      expect(
        [...container.querySelectorAll("tbody .ant-tag")].map(
          (tag) => tag.textContent,
        ),
      ).toEqual(["开启", "关闭", "开启", "关闭"]);
    } finally {
      app.unmount();
      container.remove();
    }
  });
});
