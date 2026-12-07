import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { searchModelLabels, type SearchModelId } from "../search-models";
import SearchModelForm from "./SearchModelForm.vue";

const mocks = vi.hoisted(() => ({
  vector: vi.fn(),
  generation: vi.fn(),
  scenes: vi.fn(),
}));
vi.mock("@/api/semantic-search", () => ({
  testVectorConnection: mocks.vector,
  getSearchScenes: mocks.scenes,
  testGenerationConnection: mocks.generation,
  testMultimodalConnection: vi.fn(),
  testRerankerConnection: vi.fn(),
}));
vi.mock("@/api/semantic-search/scene-prompts", async (original) => ({
  ...(await original<typeof import("@/api/semantic-search/scene-prompts")>()),
  getMultimodalPromptTemplate: vi
    .fn()
    .mockResolvedValue({ prompt: "默认提示词" }),
}));

let dispose = () => {};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.scenes.mockResolvedValue([]);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }),
  });
});
afterEach(() => dispose());

/** 挂载真实共享表单，使用用户可见控件验证迁移后的交互。 */
function mount(modelId: SearchModelId, readonly = false, enabled = true) {
  const container = document.createElement("div");
  document.body.append(container);
  const onSave = vi.fn();
  const app = createApp(SearchModelForm, {
    modelId,
    readonly,
    submitting: false,
    initial: {
      endpoint: "https://example.test/model",
      model: "old-model",
      enabled,
    },
    onSave,
  });
  app.use(Antd).use(i18n).mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  return { container, onSave };
}

it.each(Object.keys(searchModelLabels) as SearchModelId[])(
  "%s 支持修改设计器和描述，密钥仍受限",
  async (modelId) => {
    const { container, onSave } = mount(modelId);
    for (const label of ["API 密钥", "关联设计器", "SALT自主学习", "描述"]) {
      expect(container.textContent).toContain(label);
    }
    expect(
      container.querySelector<HTMLInputElement>('input[type="password"]')
        ?.disabled,
    ).toBe(true);
    const designer =
      container.querySelector<HTMLButtonElement>("[data-designer]")!;
    expect(designer.disabled).toBe(false);
    designer.click();
    const description = container.querySelector<HTMLTextAreaElement>(
      ".app-description-textarea",
    )!;
    description.value = "检索模型说明";
    description.dispatchEvent(new Event("input", { bubbles: true }));
    expect(container.textContent).toContain("模型名称");
    expect(
      container.querySelector<HTMLInputElement>('input[value="old-model"]')
        ?.disabled,
    ).toBe(true);
    expect(container.querySelectorAll('[role="switch"]')).toHaveLength(1);
    expect(container.textContent).not.toContain("对象存储连接");
    [...container.querySelectorAll("button")]
      .find(
        (button) =>
          button.textContent?.replace(/\s/g, "") ===
          i18n.global.t("common.confirmAction"),
      )!
      .click();
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        designers: [designer.dataset.designer],
        description: "检索模型说明",
      }),
    );
  },
);

it("图文向量详情不再展示检索参数，且不能测试连接", () => {
  const { container } = mount("search-vector", true);
  expect(container.textContent).not.toContain("历史保留期（天）");
  expect(container.textContent).not.toContain("默认相似度");
  expect(container.textContent).not.toContain("模型名称");
  expect(container.querySelector('[aria-label="测试连接"]')).toBeNull();
});

it("真实测试回显模型，地址变化时忽略迟到的响应", async () => {
  const { container } = mount("search-vector");
  const button = container.querySelector<HTMLButtonElement>(
    '[aria-label="测试连接"]',
  )!;
  const endpoint = container.querySelector<HTMLInputElement>(
    'input[value="https://example.test/model"]',
  )!;
  const success = { ok: true, model: "actual-model", dimension: 4096 };
  mocks.vector.mockResolvedValueOnce(success);
  button.click();
  await vi.waitFor(() =>
    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      "actual-model",
    ),
  );
  const modelName = container.querySelector<HTMLInputElement>(
    'input[value="actual-model"]',
  )!;
  expect(modelName.value).toBe("actual-model");

  let finish!: (result: typeof success) => void;
  mocks.vector.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  button.click();
  endpoint.value = "https://example.test/replacement";
  endpoint.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  finish(success);
  await vi.waitFor(() =>
    expect(button.classList.contains("ant-btn-loading")).toBe(false),
  );
  expect(container.querySelector('[role="status"]')).toBeNull();
  expect(modelName.value).toBe("");
});

it("关闭中的生成服务仅按地址测试并回填只读模型名称", async () => {
  const { container } = mount("search-generation", false, false);
  mocks.generation.mockResolvedValueOnce({
    ok: true,
    model: "tested-model",
    elapsedMs: 12,
  });
  container
    .querySelector<HTMLButtonElement>('[aria-label="测试连接"]')!
    .click();
  expect(mocks.generation).toHaveBeenCalledExactlyOnceWith(
    "https://example.test/model",
  );
  await vi.waitFor(() =>
    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      "tested-model",
    ),
  );
  expect(
    container.querySelector<HTMLInputElement>('input[value="tested-model"]')
      ?.disabled,
  ).toBe(true);
});
