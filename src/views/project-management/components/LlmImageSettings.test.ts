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
    getPromptSnapshot(): Pick<LlmImageConfig, "prompt" | "promptTemplate">;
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
  );
}

describe("大模型图像配置", () => {
  it("试标默认 10 且没有取消勾选", async () => {
    const { settings, container } = await mountSettings("trial");
    expect(container.querySelector('input[type="checkbox"]')).toBeNull();
    expect(settings.value!.getForm().trialCount).toBe(10);
  });

  it.each([0, -1, 1.5, null])("拒绝无效的试标数量 %s", async (count) => {
    const { settings, config } = await mountSettings("trial");
    // 数字控件清空时会产生 null，模拟真实的输入边界。
    Object.assign(config.value, { trialCount: count });
    await nextTick();
    await expect(settings.value!.validate()).rejects.toThrow(
      "试标数量必须是大于 0 的整数",
    );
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

  it("选中模板后无需预览即可提交，并保存最新正文快照", async () => {
    const { container, settings } = await mountSettings("prompt");
    await expect(settings.value!.validate()).rejects.toThrow(
      "请选择提示词模板",
    );
    await selectTemplate(container, "道路模板");
    expect(container.textContent).toContain("道路模板");
    expect(container.querySelector("textarea")).toBeNull();
    expect(previewButton(container)).toBeNull();
    await expect(settings.value!.validate()).resolves.toBeUndefined();
    listTemplates.mockResolvedValue([
      { ...templates[0]!, prompt: "正文已更新" },
    ]);
    await expect(settings.value!.validate()).resolves.toBeUndefined();
    expect(settings.value!.getPromptSnapshot()).toEqual({
      prompt: "正文已更新",
      promptTemplate: { id: "one", name: "道路模板" },
    });
    expect(getPromptPreview).not.toHaveBeenCalled();
  });
});
