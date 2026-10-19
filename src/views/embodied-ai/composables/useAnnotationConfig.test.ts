import { createApp, h } from "vue";
import { createI18n } from "vue-i18n";
import { expect, it, vi } from "vitest";
import messages from "@/locales/messages/zh-CN";
import {
  provideAnnotationConfig,
  useAnnotationConfig,
} from "./useAnnotationConfig";
vi.mock("ant-design-vue", () => ({
  message: { success: vi.fn(), error: vi.fn() },
}));
it("applies uploaded config to consumers and retains it after invalid input", async () => {
  let provider!: ReturnType<typeof provideAnnotationConfig>;
  let consumer!: ReturnType<typeof useAnnotationConfig>;
  const child = {
    setup() {
      consumer = useAnnotationConfig();
      return () => h("div");
    },
  };
  const app = createApp({
    setup() {
      provider = provideAnnotationConfig();
      return () => h(child);
    },
  });
  app.use(
    createI18n({ legacy: false, locale: "zh", messages: { zh: messages } }),
  );
  app.mount(document.createElement("div"));
  try {
    const target = {
      value: "config.json",
      files: [
        {
          text: async () =>
            JSON.stringify({
              actionNames: [{ value: "grasp", label: "抓握" }],
              targetClasses: ["机械零件"],
            }),
        },
      ],
    };
    await provider.handleConfigFile({ target } as unknown as Event);
    expect(target.value).toBe("");
    expect(consumer.actionName("grasp")).toBe("抓握");
    expect(consumer.frequent.value).toEqual([
      { value: "grasp", label: "抓握" },
    ]);
    expect(consumer.classes.value[0]?.value).toBe("机械零件");
    expect(consumer.actionName("GraspProduct")).toBe("抓取商品");
    expect(() => provider.applyConfig({ actionNames: [] })).toThrow();
    expect(consumer.actionName("grasp")).toBe("抓握");
  } finally {
    app.unmount();
  }
});
