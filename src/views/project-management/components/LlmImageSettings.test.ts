import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { createDefaultLlmConfig } from "@/api/llm-image-project/defaults";
import type { LlmImageConfig } from "@/api/llm-image-project/types";
import LlmImageSettings from "./LlmImageSettings.vue";

const { getSystemConfig, getPromptPreview, listTemplates } = vi.hoisted(() => ({
  getSystemConfig: vi.fn(),
  getPromptPreview: vi.fn(),
  listTemplates: vi.fn(),
}));
vi.mock("@/api/prompt-templates", () => ({
  listProjectPromptTemplates: listTemplates,
}));
const templates = [
  { id: "one", name: "道路模板", prompt: "  道路提示词\n", description: "" },
  { id: "two", name: "路口模板", prompt: "  道路提示词\n", description: "" },
];
vi.mock("@/api/llm-image-project", () => ({
  getLlmImageModelOptions: async () => [
    { id: "design-vision", name: "旧候选", designOnly: true },
  ],
  getLlmImageSystemConfig: getSystemConfig,
  getLlmPromptStructurePreview: getPromptPreview,
}));
let dispose = () => {};
beforeEach(() => {
  listTemplates.mockReset().mockResolvedValue(templates);
  getPromptPreview.mockReset();
  getSystemConfig.mockReset().mockResolvedValue({
    version: 3,
    modelId: "system-vision",
    modelName: "管理员配置的模型",
    mapping: createDefaultLlmConfig().mapping,
    designOnly: true,
  });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => dispose());

/** 挂载真实表单与双向绑定，验证校验和交互产生的配置。 */
async function mountSettings(
  section: "model" | "trial" | "prompt" = "model",
  value = createDefaultLlmConfig(),
) {
  const config = ref(value);
  const settings = ref<{
    validate(): Promise<void>;
    getForm(): LlmImageConfig;
  }>();
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(LlmImageSettings, {
        ref: settings,
        section,
        mode: "create",
        modelValue: config.value,
        "onUpdate:modelValue": (next: LlmImageConfig) => {
          config.value = next;
        },
      }),
  });
  app.use(i18n).use(Antd);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  await nextTick();
  return { config, settings, container };
}

/** 使用搜索下拉框的真实选项完成选择。 */
async function selectTemplate(container: HTMLElement, name: string) {
  await vi.waitFor(() => {
    expect(container.querySelector('[aria-label="提示词模板"]')).not.toBeNull();
  });
  container
    .querySelector(".ant-select-selector")!
    .dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
  await vi.waitFor(() => {
    const option = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option-content",
      ),
    ).find((item) => item.textContent === name);
    expect(option).toBeDefined();
    option!.click();
  });
  await nextTick();
}

/** 复用页面的结构预览入口。 */
function previewButton(container: HTMLElement) {
  return container.querySelector<HTMLButtonElement>(
    '[aria-label="生成结构预览"]',
  )!;
}

describe("大模型图像配置", () => {
  it("默认试标10张且允许取消后保留数量", async () => {
    const { config, container } = await mountSettings("trial");
    expect(config.value).toMatchObject({
      trialEnabled: true,
      trialCount: 10,
      inputMode: "image",
      frameInterval: 1,
    });
    container
      .querySelector<HTMLInputElement>('input[type="checkbox"]')!
      .click();
    await nextTick();
    expect(config.value.trialEnabled).toBe(false);
    expect(config.value.trialCount).toBe(10);
  });

  it("读取管理员指定模型及协议并冻结版本，创建页没有技术配置表单", async () => {
    const value = createDefaultLlmConfig();
    value.modelId = "old-choice";
    const { settings, container } = await mountSettings("model", value);
    await settings.value!.validate();
    expect(settings.value!.getForm()).toMatchObject({
      modelId: "system-vision",
      modelName: "管理员配置的模型",
      systemConfigVersion: 3,
      mapping: createDefaultLlmConfig().mapping,
    });
    expect(container.textContent).not.toContain("视觉模型服务");
    expect(container.textContent).not.toContain("结果解析");
    expect(container.querySelector("input, textarea, .ant-select")).toBeNull();
  });

  it("没有管理员配置时阻止创建，不自动取模型候选", async () => {
    getSystemConfig.mockRejectedValue(new Error("未配置"));
    const { settings, container } = await mountSettings();
    await expect(settings.value!.validate()).rejects.toBeDefined();
    expect(container.textContent).toContain("管理员");
  });

  it("使用只读模板原文生成结构，正文更新后禁止提交旧预览", async () => {
    getPromptPreview.mockResolvedValue({
      source: "model",
      systemConfigVersion: 3,
      outputType: "array",
      issues: [],
      rules: [],
      sections: [
        { title: "人体属性", fields: [{ name: "自定义描述", type: "string" }] },
      ],
    });
    const value = {
      ...createDefaultLlmConfig(),
      modelId: "system-vision",
      systemConfigVersion: 3,
    };
    const { container, settings } = await mountSettings("prompt", value);
    await expect(settings.value!.validate()).rejects.toThrow(
      "请选择提示词模板",
    );
    await selectTemplate(container, "道路模板");
    const prompt = container.querySelector<HTMLTextAreaElement>("textarea")!;
    expect(prompt.readOnly).toBe(true);
    expect(prompt.value).toBe(templates[0]!.prompt);
    await expect(settings.value!.validate()).rejects.toThrow("生成结构预览");
    previewButton(container).click();
    await vi.waitFor(() =>
      expect(container.textContent).toContain("自定义描述"),
    );
    expect(getPromptPreview).toHaveBeenCalledWith(templates[0]!.prompt);
    await expect(settings.value!.validate()).resolves.toBeUndefined();
    listTemplates.mockResolvedValue([
      { ...templates[0]!, prompt: "正文已更新" },
      templates[1]!,
    ]);
    await expect(settings.value!.validate()).rejects.toThrow("生成结构预览");
    expect(container.textContent).toContain("预览已失效");
    expect(container.textContent).not.toContain("自定义描述");
    previewButton(container).click();
    await vi.waitFor(() =>
      expect(container.textContent).toContain("自定义描述"),
    );
    expect(getPromptPreview).toHaveBeenLastCalledWith("正文已更新");
    await expect(settings.value!.validate()).resolves.toBeUndefined();
  });

  it("预览失败时禁止创建，重试成功后可提交", async () => {
    getPromptPreview.mockRejectedValueOnce(new Error("结构生成服务未配置"));
    const value = {
      ...createDefaultLlmConfig(),
      modelId: "system-vision",
      systemConfigVersion: 3,
    };
    const { container, settings } = await mountSettings("prompt", value);
    expect(previewButton(container).disabled).toBe(true);
    await selectTemplate(container, "道路模板");
    previewButton(container).click();
    await vi.waitFor(() =>
      expect(container.textContent).toContain("结构生成服务未配置"),
    );
    getPromptPreview.mockResolvedValue({
      source: "model",
      systemConfigVersion: 3,
      outputType: "array",
      issues: [],
      rules: [],
      sections: [],
    });
    await expect(settings.value!.validate()).rejects.toThrow("生成结构预览");
    previewButton(container).click();
    await vi.waitFor(() => expect(container.textContent).toContain("输出格式"));
    await expect(settings.value!.validate()).resolves.toBeUndefined();
  });

  it("生成中切换到正文相同的模板，迟到响应仍会失效", async () => {
    let resolveRequest!: (value: object) => void;
    getPromptPreview.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );
    const value = {
      ...createDefaultLlmConfig(),
      modelId: "system-vision",
      systemConfigVersion: 3,
    };
    const { container, settings } = await mountSettings("prompt", value);
    await selectTemplate(container, "道路模板");
    previewButton(container).click();
    await vi.waitFor(() => expect(getPromptPreview).toHaveBeenCalledTimes(1));
    await selectTemplate(container, "路口模板");
    resolveRequest({
      source: "model",
      systemConfigVersion: 3,
      outputType: "object",
      issues: [],
      rules: [],
      sections: [{ title: "旧请求结果", fields: [] }],
    });
    await nextTick();
    await nextTick();
    expect(container.textContent).toContain("预览已失效");
    expect(container.textContent).not.toContain("旧请求结果");
    await expect(settings.value!.validate()).rejects.toThrow("生成结构预览");
  });
});
