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
  generation: vi.fn(),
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
  testGenerationConnection: mocks.generation,
  defaultGenerationSettings: {
    enabled: true,
    endpoint: "https://service/api/platform/generation",
    model: "Qwen3-VL-2B-Instruct",
  },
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
it("旧设置补齐生成默认值并随现有配置一起保存", async () => {
  const container = await mountPage();
  const endpoint = container.querySelector<HTMLInputElement>(
    '[aria-label="生成服务地址"]',
  );
  expect(endpoint?.value).toBe("https://service/api/platform/generation");
  const model = container.querySelector<HTMLInputElement>(
    '[aria-label="生成模型"]',
  )!;
  expect(model.value).toBe("Qwen3-VL-2B-Instruct");
  model.value = "configured-model";
  model.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  [...container.querySelectorAll("button")]
    .find((button) => button.textContent?.includes("保存配置"))!
    .click();
  await vi.waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "R0",
      expect.objectContaining({
        endpoint: mocks.settings.endpoint,
        generation: {
          enabled: true,
          endpoint: "https://service/api/platform/generation",
          model: "configured-model",
        },
      }),
      [],
    ),
  );
});
it("开启时生成字段必填，关闭后空值不阻止保存且禁止测试", async () => {
  const container = await mountPage();
  const endpoint = container.querySelector<HTMLInputElement>(
    '[aria-label="生成服务地址"]',
  )!;
  expect(endpoint).not.toBeNull();
  endpoint.value = "";
  endpoint.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  const save = [...container.querySelectorAll("button")].find((button) =>
    button.textContent?.includes("保存配置"),
  )!;
  save.click();
  await nextTick();
  expect(mocks.save).not.toHaveBeenCalled();
  container
    .querySelector<HTMLButtonElement>('[aria-label="启用生成服务"]')!
    .click();
  await nextTick();
  expect(endpoint.disabled).toBe(true);
  expect(
    container.querySelector<HTMLButtonElement>(
      '[aria-label="测试生成服务连接"]',
    )!.disabled,
  ).toBe(true);
  save.click();
  await vi.waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "R0",
      expect.objectContaining({
        generation: expect.objectContaining({ enabled: false, endpoint: "" }),
      }),
      [],
    ),
  );
});
it("测试生成配置显示真实模型和耗时，参数变化清除结果并丢弃迟到响应", async () => {
  mocks.generation.mockResolvedValue({
    ok: true,
    model: "configured-model",
    elapsedMs: 321,
  });
  const container = await mountPage();
  const button = container.querySelector<HTMLButtonElement>(
    '[aria-label="测试生成服务连接"]',
  );
  expect(button).not.toBeNull();
  button!.click();
  await vi.waitFor(() => expect(container.textContent).toContain("321"));
  expect(mocks.generation).toHaveBeenLastCalledWith({
    enabled: true,
    endpoint: "https://service/api/platform/generation",
    model: "Qwen3-VL-2B-Instruct",
  });
  expect(container.textContent).toContain("configured-model");
  let resolve!: (value: {
    ok: boolean;
    model: string;
    elapsedMs: number;
  }) => void;
  mocks.generation.mockImplementationOnce(
    () => new Promise((done) => (resolve = done)),
  );
  button!.click();
  await nextTick();
  const model = container.querySelector<HTMLInputElement>(
    '[aria-label="生成模型"]',
  )!;
  model.value = "new-input";
  model.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  expect(container.textContent).not.toContain("321");
  resolve({ ok: true, model: "late-model", elapsedMs: 999 });
  await nextTick();
  await nextTick();
  expect(container.textContent).not.toContain("999");
  expect(model.value).toBe("new-input");
});
