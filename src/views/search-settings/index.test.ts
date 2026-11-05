import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import Shell from "@/components/Form/FormPageShell.vue";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  save: vi.fn(),
  test: vi.fn(),
  storage: vi.fn(),
  settings: {
    endpoint: "https://example.test/api",
    model: "old-model",
    threshold: 0.6,
    historyDays: 30,
    connections: [],
  },
}));
vi.mock("@/api/semantic-search", () => ({
  saveSettings: mocks.save,
  testVectorConnection: mocks.test,
  testStorageConnection: mocks.storage,
  liveSearchEnabled: true,
}));
vi.mock("@/stores/semantic-search", () => ({
  useSemanticSearchStore: () => ({
    refresh: mocks.refresh,
    state: { settings: mocks.settings },
  }),
}));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({ user: { roleCode: "R0" }, menus: [] }),
}));
import Page from "./index.vue";
let dispose = () => {};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.refresh.mockResolvedValue(undefined);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => dispose());
/** 挂载实际配置表单，测试只操作用户可见控件。 */
async function mountPage() {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(Page);
  app.use(Antd).use(i18n).component("DmAppFormPageShell", Shell);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await vi.waitFor(() =>
    expect(container.querySelector("input")).not.toBeNull(),
  );
  return container;
}
it("模型只读且连接返回版本和结果显示在按钮右侧", async () => {
  mocks.test.mockResolvedValue({
    ok: true,
    model: "service-model",
    dimension: 2048,
  });
  const container = await mountPage();
  const button = container.querySelector<HTMLButtonElement>(
    '[aria-label="测试连接"]',
  );
  expect(button).not.toBeNull();
  button!.click();
  await vi.waitFor(() =>
    expect(
      [...container.querySelectorAll("input")].some(
        (i) => i.value === "service-model" && i.disabled,
      ),
    ).toBe(true),
  );
  expect(container.querySelector('[role="status"]')?.textContent).toContain(
    "2048",
  );
});
it("地址变化清空旧模型，空地址阻止测试及保存", async () => {
  const container = await mountPage();
  const input = container.querySelector<HTMLInputElement>("input")!;
  input.value = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  container
    .querySelector<HTMLButtonElement>('[aria-label="测试连接"]')!
    .click();
  [...container.querySelectorAll("button")]
    .find((b) => b.textContent?.includes("保存配置"))!
    .click();
  await nextTick();
  expect(mocks.test).not.toHaveBeenCalled();
  expect(mocks.save).not.toHaveBeenCalled();
  expect(
    [...container.querySelectorAll("input")].some(
      (i) => i.value === "old-model",
    ),
  ).toBe(false);
});
