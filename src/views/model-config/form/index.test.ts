import { createApp, defineComponent, h, onMounted } from "vue";
import { createPinia } from "pinia";
import { createI18n } from "vue-i18n";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EditModelForm } from "../components/EditModelModal.vue";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  getModelConfigDetailApi: vi.fn(),
  updateModelConfigApi: vi.fn(),
}));
const routerMocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => ({
      fullPath: "/model-config/7/edit",
      name: "model-config-edit",
      params: { id: "7" },
    }),
    useRouter: () => routerMocks,
  };
});

vi.mock("@/api/model-config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/model-config")>();
  return { ...actual, ...apiMocks };
});

vi.mock("../components/EditModelModal.vue", () => ({
  default: defineComponent({
    emits: ["submit"],
    setup(_, { emit }) {
      onMounted(() =>
        emit("submit", {
          apiKey: "updated-secret",
          designers: ["ct"],
          endpoint: "https://model.example/v2/predict",
          labels: [],
          name: "ThyroidNet Pro",
          purpose: "updated description",
          supportsIteration: true,
        } satisfies EditModelForm),
      );
      return () => h("div", "edit model form");
    },
  }),
}));

import ModelConfigFormPage from "./index.vue";

afterEach(() => {
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

describe("model config edit page", () => {
  it("includes model name and API endpoint in the update payload", async () => {
    apiMocks.getModelConfigDetailApi.mockResolvedValue({
      accuracy: 0.93,
      apiEndpoint: "https://model.example/predict",
      apiKey: "secret",
      apiProtocol: "HTTP_JSON",
      createdAt: "2026-09-01 09:15:00",
      createdBy: 1,
      latestVersionId: 12,
      labels: [],
      modelDesc: "description",
      modelId: 7,
      modelName: "ThyroidNet",
      selfIterationEnabled: true,
      selfIterationSupported: true,
      status: "ENABLED",
      updatedAt: "2026-09-20 10:30:00",
      updatedBy: 1,
      versionNo: "v1.2.0",
    });
    apiMocks.updateModelConfigApi.mockResolvedValue(true);
    const container = document.createElement("div");
    const app = createApp(ModelConfigFormPage);
    app.use(createPinia());
    app.use(
      createI18n({
        legacy: false,
        locale: "zh-CN",
        messages: { "zh-CN": zhCN },
      }),
    );
    app.mount(container);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(apiMocks.updateModelConfigApi).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        apiEndpoint: "https://model.example/v2/predict",
        modelName: "ThyroidNet Pro",
      }),
    );
    app.unmount();
  });
});
