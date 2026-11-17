import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { createDefaultLlmConfig } from "@/api/llm-image-project/defaults";
import type { LlmImageConfig } from "@/api/llm-image-project/types";
import LlmImageSettings from "./LlmImageSettings.vue";

const { getSystemConfig, getPromptPreview } = vi.hoisted(() => ({
  getSystemConfig: vi.fn(),
  getPromptPreview: vi.fn(),
}));
vi.mock("@/api/llm-image-project", () => ({
  getLlmImageModelOptions: async () => [
    { id: "design-vision", name: "旧候选", designOnly: true },
  ],
  getLlmImageSystemConfig: getSystemConfig,
  getLlmPromptStructurePreview: getPromptPreview,
}));
let dispose = () => {};
beforeEach(() => {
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

  it("图标按钮生成右侧结构预览，提示词编辑后旧结果失效", async () => {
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
    const { container } = await mountSettings("prompt", value);
    const generate = container.querySelector<HTMLButtonElement>(
      '[aria-label="生成结构预览"]',
    )!;
    expect(generate).not.toBeNull();
    generate.click();
    await vi.waitFor(() =>
      expect(container.textContent).toContain("自定义描述"),
    );
    expect(getPromptPreview).toHaveBeenCalledWith(value.prompt);
    const prompt = container.querySelector<HTMLTextAreaElement>("textarea")!;
    prompt.value += "修改提示词";
    prompt.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(container.textContent).toContain("预览已失效");
    expect(container.textContent).not.toContain("自定义描述");
  });

  it("生成失败后可重试且空提示词禁用图标，预览不成为创建门槛", async () => {
    getPromptPreview.mockRejectedValueOnce(new Error("结构生成服务未配置"));
    const value = {
      ...createDefaultLlmConfig(),
      modelId: "system-vision",
      systemConfigVersion: 3,
    };
    const { container, settings } = await mountSettings("prompt", value);
    const generate = container.querySelector<HTMLButtonElement>(
      '[aria-label="生成结构预览"]',
    )!;
    await expect(settings.value!.validate()).resolves.toBeUndefined();
    generate.click();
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
    await nextTick();
    await vi.waitFor(() => expect(generate.disabled).toBe(false));
    container
      .querySelector<HTMLButtonElement>('[aria-label="生成结构预览"]')!
      .click();
    await vi.waitFor(() => expect(getPromptPreview).toHaveBeenCalledTimes(2));
    const prompt = container.querySelector<HTMLTextAreaElement>("textarea")!;
    prompt.value = " ";
    prompt.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(
      container.querySelector<HTMLButtonElement>('[aria-label="生成结构预览"]')!
        .disabled,
    ).toBe(true);
  });

  it("生成中修改提示词后迟到响应不能冒充当前结构", async () => {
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
    const { container } = await mountSettings("prompt", value);
    container
      .querySelector<HTMLButtonElement>('[aria-label="生成结构预览"]')!
      .click();
    await nextTick();
    const prompt = container.querySelector<HTMLTextAreaElement>("textarea")!;
    prompt.value = "新的提示词";
    prompt.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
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
  });

  it("管理员配置成功后仍校验提示词必填", async () => {
    const value = createDefaultLlmConfig();
    value.prompt = " ";
    const { settings } = await mountSettings("model", value);
    await expect(settings.value!.validate()).rejects.toThrow("提示词");
  });
});
