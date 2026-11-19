import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { SearchSettings } from "@/api/semantic-search/types";
import Shell from "@/components/Form/FormPageShell.vue";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  save: vi.fn(),
  test: vi.fn(),
  storage: vi.fn(),
  generation: vi.fn(),
  reranker: vi.fn(),
  multimodal: vi.fn(),
  promptTemplate: vi.fn(),
  scenes: [] as { id: number; name: string }[],
  settings: {
    endpoint: "https://example.test/api",
    model: "old-model",
    threshold: 0.6,
    historyDays: 30,
    connections: [],
  } as SearchSettings,
}));
vi.mock("@/api/semantic-search", () => ({
  saveSettings: mocks.save,
  testVectorConnection: mocks.test,
  testStorageConnection: mocks.storage,
  testGenerationConnection: mocks.generation,
  testRerankerConnection: mocks.reranker,
  testMultimodalConnection: mocks.multimodal,
  defaultMultimodalSettings: {
    enabled: false,
    endpoint: "https://service/api/platform/multimodal",
    model: "",
  },
  defaultRerankerSettings: {
    enabled: false,
    endpoint: "https://service/api/platform/reranker",
    model: "",
    threshold: 0.5,
  },
  defaultGenerationSettings: {
    enabled: true,
    endpoint: "https://service/api/platform/generation",
    model: "",
  },
  liveSearchEnabled: true,
}));
vi.mock("@/stores/semantic-search", () => ({
  useSemanticSearchStore: () => ({
    refresh: mocks.refresh,
    get scenes() {
      return mocks.scenes;
    },
    state: { settings: mocks.settings },
  }),
}));
vi.mock("@/api/semantic-search/scene-prompts", async (original) => ({
  ...(await original<typeof import("@/api/semantic-search/scene-prompts")>()),
  getMultimodalPromptTemplate: mocks.promptTemplate,
}));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({ user: { roleCode: "R0" }, menus: [] }),
}));
import Page from "./index.vue";
let dispose = () => {};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.scenes = [];
  mocks.promptTemplate.mockResolvedValue({
    prompt: "服务默认提示词",
    maxLength: 3800,
  });
  delete mocks.settings.reranker;
  delete mocks.settings.multimodal;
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
it("图文向量对旧设置默认开启，关闭后随配置保存", async () => {
  const container = await mountPage();
  const toggle = container.querySelector<HTMLButtonElement>(
    '[role="switch"][aria-label="启用图文向量"]',
  )!;
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  expect(
    [...container.querySelectorAll(".ant-form-item-label label")].filter(
      (label) => label.textContent === "API地址",
    ),
  ).toHaveLength(4);
  toggle.click();
  await nextTick();
  [...container.querySelectorAll("button")]
    .find((button) => button.textContent?.includes("保存配置"))!
    .click();
  await vi.waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "R0",
      expect.objectContaining({ vectorEnabled: false }),
      [],
    ),
  );
});
it("页面不提供对象存储连接，后端空连接不阻止保存模型", async () => {
  const old = mocks.settings.connections;
  mocks.settings.connections = [
    {
      id: "backend",
      name: "后端存储",
      endpoint: "",
      bucket: "private",
      prefix: "private/",
      enabled: true,
    },
  ];
  try {
    const container = await mountPage();
    expect(container.textContent).not.toContain("对象存储连接");
    expect(container.textContent).not.toContain("新增连接");
    expect(
      [...container.querySelectorAll("input")].some(
        (input) => input.value === "private",
      ),
    ).toBe(false);
    [...container.querySelectorAll("button")]
      .find((b) => b.textContent?.includes("保存配置"))!
      .click();
    await vi.waitFor(() => expect(mocks.save).toHaveBeenCalled());
    expect(mocks.storage).not.toHaveBeenCalled();
  } finally {
    mocks.settings.connections = old;
  }
});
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
    '[aria-label="生成模型API地址"]',
  );
  expect(endpoint?.value).toBe("https://service/api/platform/generation");
  const model = container.querySelector<HTMLInputElement>(
    '[aria-label="生成模型"]',
  )!;
  expect(model.value).toBe("");
  expect(model.disabled).toBe(true);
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
          model: "",
        },
      }),
      [],
    ),
  );
});
it("开启时生成字段必填，关闭后空值不阻止保存且禁止测试", async () => {
  const container = await mountPage();
  const endpoint = container.querySelector<HTMLInputElement>(
    '[aria-label="生成模型API地址"]',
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
    model: "",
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
  expect(model.value).toBe("configured-model");
  const endpoint = container.querySelector<HTMLInputElement>(
    '[aria-label="生成模型API地址"]',
  )!;
  endpoint.value = "https://new.test/generation";
  endpoint.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  expect(container.textContent).not.toContain("321");
  resolve({ ok: true, model: "late-model", elapsedMs: 999 });
  await nextTick();
  await nextTick();
  expect(container.textContent).not.toContain("999");
  expect(model.value).toBe("");
});
it("重排配置可启用、验证必填、保存和重置", async () => {
  const container = await mountPage();
  const enabled = container.querySelector<HTMLButtonElement>(
    '[aria-label="启用重排服务"]',
  );
  expect(enabled).not.toBeNull();
  const model = container.querySelector<HTMLInputElement>(
    '[aria-label="重排模型"]',
  )!;
  expect(model.value).toBe("");
  expect(model.disabled).toBe(true);
  enabled!.click();
  await nextTick();
  expect(model.disabled).toBe(true);
  const endpoint = container.querySelector<HTMLInputElement>(
    '[aria-label="重排模型API地址"]',
  )!;
  const address = endpoint.value;
  endpoint.value = "";
  endpoint.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  const save = [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("保存配置"),
  )!;
  save.click();
  await nextTick();
  expect(mocks.save).not.toHaveBeenCalled();
  const test = container.querySelector<HTMLButtonElement>(
    '[aria-label="测试重排服务连接"]',
  )!;
  test.click();
  await nextTick();
  expect(mocks.reranker).not.toHaveBeenCalled();
  endpoint.value = address;
  endpoint.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  save.click();
  await vi.waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "R0",
      expect.objectContaining({
        reranker: {
          enabled: true,
          endpoint: "https://service/api/platform/reranker",
          model: "",
          threshold: 0.5,
        },
      }),
      [],
    ),
  );
  [...container.querySelectorAll("button")]
    .find((b) => b.textContent?.replace(/\s/g, "") === "重置")!
    .click();
  await vi.waitFor(() =>
    expect(
      container.querySelector<HTMLInputElement>('[aria-label="重排模型"]')!
        .value,
    ).toBe(""),
  );
});
it("重排测试显示真实反馈，参数修改后恢复仍丢弃旧响应", async () => {
  const container = await mountPage();
  const enabled = container.querySelector<HTMLButtonElement>(
    '[aria-label="启用重排服务"]',
  );
  expect(enabled).not.toBeNull();
  enabled!.click();
  await nextTick();
  const test = container.querySelector<HTMLButtonElement>(
    '[aria-label="测试重排服务连接"]',
  )!;
  mocks.reranker.mockResolvedValueOnce({
    ok: true,
    model: "Qwen3-VL-Reranker-2B",
    revision: "rev",
    score: 0.6,
    elapsedMs: 1234,
  });
  test.click();
  await vi.waitFor(() => expect(container.textContent).toContain("1234ms"));
  expect(mocks.reranker).toHaveBeenCalledWith({
    enabled: true,
    endpoint: "https://service/api/platform/reranker",
    model: "",
    threshold: 0.5,
  });
  mocks.reranker.mockRejectedValueOnce(new Error("重排服务繁忙"));
  test.click();
  await vi.waitFor(() =>
    expect(container.textContent).toContain("重排服务繁忙"),
  );
  let resolve!: (value: {
    ok: boolean;
    model: string;
    elapsedMs: number;
  }) => void;
  mocks.reranker.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  test.click();
  await nextTick();
  expect(
    container.querySelector<HTMLButtonElement>(
      '[aria-label="测试生成服务连接"]',
    )!.disabled,
  ).toBe(true);
  const endpoint = container.querySelector<HTMLInputElement>(
    '[aria-label="重排模型API地址"]',
  )!;
  const previous = endpoint.value;
  for (const value of ["https://new.test/reranker", previous]) {
    endpoint.value = value;
    endpoint.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
  }
  resolve({ ok: true, model: previous, elapsedMs: 99999 });
  await nextTick();
  await nextTick();
  expect(container.textContent).not.toContain("99999");
  expect(container.textContent).not.toContain("重排服务繁忙");
});

it("服务器已保存的重排配置正常回显，重置恢复服务器值", async () => {
  mocks.settings.reranker = {
    enabled: true,
    endpoint: "https://configured/api/reranker",
    model: "configured-reranker",
  };
  const container = await mountPage();
  const endpoint = container.querySelector<HTMLInputElement>(
    '[aria-label="重排模型API地址"]',
  )!;
  const model = container.querySelector<HTMLInputElement>(
    '[aria-label="重排模型"]',
  )!;
  expect(endpoint.value).toBe("https://configured/api/reranker");
  expect(model.value).toBe("configured-reranker");
  expect(model.disabled).toBe(true);
  endpoint.value = "https://new.test/reranker";
  endpoint.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  [...container.querySelectorAll("button")]
    .find((b) => b.textContent?.replace(/\s/g, "") === "重置")!
    .click();
  await vi.waitFor(() =>
    expect(
      container.querySelector<HTMLInputElement>('[aria-label="重排模型"]')!
        .value,
    ).toBe("configured-reranker"),
  );
  expect(mocks.settings.reranker.model).toBe("configured-reranker");
});
it("重排关闭时禁用测试，空草稿允许保存", async () => {
  mocks.settings.reranker = { enabled: false, endpoint: "", model: "" };
  const container = await mountPage();
  const model = container.querySelector<HTMLInputElement>(
    '[aria-label="重排模型"]',
  )!;
  expect(model.disabled).toBe(true);
  expect(
    container.querySelector<HTMLButtonElement>(
      '[aria-label="测试重排服务连接"]',
    )!.disabled,
  ).toBe(true);
  [...container.querySelectorAll("button")]
    .find((b) => b.textContent?.includes("保存配置"))!
    .click();
  await vi.waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "R0",
      expect.objectContaining({
        reranker: { enabled: false, endpoint: "", model: "", threshold: 0.5 },
      }),
      [],
    ),
  );
});
it("默认重排相关度独立保存和重置", async () => {
  mocks.settings.reranker = {
    enabled: true,
    endpoint: "https://configured/reranker",
    model: "Qwen3-VL-Reranker-2B",
    threshold: 0.45,
  };
  const container = await mountPage();
  const threshold = container.querySelector<HTMLInputElement>(
    '[aria-label="默认重排相关度"]',
  );
  expect(threshold).not.toBeNull();
  expect(threshold!.value).toBe("0.45");
  threshold!.value = "0.7";
  threshold!.dispatchEvent(new Event("input", { bubbles: true }));
  threshold!.dispatchEvent(new Event("change", { bubbles: true }));
  await nextTick();
  [...container.querySelectorAll("button")]
    .find((b) => b.textContent?.includes("保存配置"))!
    .click();
  await vi.waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "R0",
      expect.objectContaining({
        reranker: expect.objectContaining({ threshold: 0.7 }),
      }),
      [],
    ),
  );
  await vi.waitFor(() =>
    expect(
      [...container.querySelectorAll("button")].find(
        (b) => b.textContent?.replace(/\s/g, "") === "重置",
      )!.disabled,
    ).toBe(false),
  );
  [...container.querySelectorAll("button")]
    .find((b) => b.textContent?.replace(/\s/g, "") === "重置")!
    .click();
  await vi.waitFor(() =>
    expect(
      container.querySelector<HTMLInputElement>(
        '[aria-label="默认重排相关度"]',
      )!.value,
    ).toBe("0.45"),
  );
});
it("默认重排相关度初始0.50且清空后不能保存", async () => {
  const container = await mountPage();
  const input = container.querySelector<HTMLInputElement>(
    '[aria-label="默认重排相关度"]',
  )!;
  expect(input.value).toBe("0.50");
  expect(container.textContent).toContain("默认相似度");
  expect(container.textContent).not.toContain("默认相似度门槛");
  container
    .querySelector<HTMLButtonElement>('[aria-label="启用重排服务"]')!
    .click();
  await nextTick();
  input.value = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await nextTick();
  [...container.querySelectorAll("button")]
    .find((b) => b.textContent?.includes("保存配置"))!
    .click();
  await nextTick();
  expect(mocks.save).not.toHaveBeenCalled();
});

it("多模态配置沿用保存、真实测试和关闭规则，修改参数清空测试结果", async () => {
  const container = await mountPage();
  const toggle = container.querySelector<HTMLButtonElement>(
    '[aria-label="启用多模态大模型"]',
  )!;
  expect(toggle).not.toBeNull();
  const endpoint = container.querySelector<HTMLInputElement>(
    '[aria-label="多模态大模型API地址"]',
  )!;
  const model = container.querySelector<HTMLInputElement>(
    '[aria-label="多模态大模型名称"]',
  )!;
  let test = container.querySelector<HTMLButtonElement>(
    '[aria-label="测试多模态大模型连接"]',
  )!;
  expect(model.value).toBe("");
  expect(endpoint.disabled).toBe(true);
  expect(test.disabled).toBe(true);
  toggle.click();
  await nextTick();
  expect(model.disabled).toBe(true);
  mocks.multimodal.mockResolvedValue({
    ok: true,
    model: "deployment-selected-vision-model",
    revision: "revision",
    elapsedMs: 125,
  });
  test = container.querySelector<HTMLButtonElement>(
    '[aria-label="测试多模态大模型连接"]',
  )!;
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  expect(test.disabled).toBe(false);
  test.click();
  await vi.waitFor(() =>
    expect(mocks.multimodal).toHaveBeenCalledWith({
      enabled: true,
      endpoint: endpoint.value,
      model: "",
    }),
  );
  await vi.waitFor(() => expect(container.textContent).toContain("耗时 125ms"));
  expect(model.value).toBe("deployment-selected-vision-model");
  endpoint.value = "";
  endpoint.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  expect(model.value).toBe("");
  expect(container.textContent).not.toContain("耗时 125ms");
  const save = [
    ...container.querySelectorAll<HTMLButtonElement>("button"),
  ].find((b) => b.textContent?.includes("保存配置"))!;
  save.click();
  await nextTick();
  expect(mocks.save).not.toHaveBeenCalled();
  toggle.click();
  await nextTick();
  save.click();
  await vi.waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "R0",
      expect.objectContaining({
        multimodal: { enabled: false, endpoint: endpoint.value, model: "" },
      }),
      [],
    ),
  );
});

it("按场景保存提示词随整页提交，空内容阻止保存，重置恢复已保存内容", async () => {
  mocks.scenes = [
    { id: 1, name: "自动驾驶" },
    { id: 2, name: "医学影像" },
  ];
  mocks.settings.multimodal = {
    enabled: true,
    endpoint: "https://service/api/platform/multimodal",
    model: "Qwen2.5-VL-7B-Instruct-AWQ",
    scenePrompts: { "1": "道路已保存", "2": "第二场景已保存" },
  };
  const page = await mountPage();
  await vi.waitFor(() =>
    expect(
      page.querySelector<HTMLTextAreaElement>('[aria-label="场景提示词"]')
        ?.value,
    ).toBe("道路已保存"),
  );
  const input = page.querySelector<HTMLTextAreaElement>(
    '[aria-label="场景提示词"]',
  )!;
  input.value = "道路修改后提示词";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  [...page.querySelectorAll<HTMLButtonElement>("button")]
    .find((button) => button.textContent?.includes("保存配置"))!
    .click();
  await vi.waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "R0",
      expect.objectContaining({
        multimodal: expect.objectContaining({
          scenePrompts: { "1": "道路修改后提示词", "2": "第二场景已保存" },
        }),
      }),
      [],
    ),
  );
  mocks.save.mockClear();
  await vi.waitFor(() =>
    expect(
      page.querySelector<HTMLButtonElement>(
        'button[aria-label="恢复默认提示词"]',
      )?.disabled,
    ).toBe(false),
  );
  input.value = "   ";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  [...page.querySelectorAll<HTMLButtonElement>("button")]
    .find((button) => button.textContent?.includes("保存配置"))!
    .click();
  await nextTick();
  expect(mocks.save).not.toHaveBeenCalled();
  [...page.querySelectorAll<HTMLButtonElement>("button")]
    .find((button) => button.textContent?.replace(/\s/g, "") === "重置")!
    .click();
  await vi.waitFor(() => expect(input.value).toBe("道路已保存"));
});
