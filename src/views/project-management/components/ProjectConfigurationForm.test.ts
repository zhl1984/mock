import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { useMockFileStorage } from "@/test/mock-file-storage";
import { createDefaultLlmConfig } from "@/api/llm-image-project/defaults";
import type { ProjectDetailDisplay } from "../types";
import ProjectConfigurationForm from "./ProjectConfigurationForm.vue";

vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/stores/dataset", () => ({
  useDatasetStore: () => ({ datasets: [], status: "initialized" }),
}));
vi.mock("@/stores/member", () => ({
  useMemberStore: () => ({ tree: [], initialize: async () => undefined }),
}));
vi.mock("@/stores/quality-plan", () => ({
  useQualityPlanStore: () => ({
    qualityPlans: [],
    status: "initialized",
    initialize: async () => undefined,
  }),
}));

useMockFileStorage();
let dispose = () => {};
afterEach(() => dispose());
beforeEach(() => {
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

/** 不替换子表单，校验真实类型事件和分区插槽之间的协作。 */
async function mountForm(snapshot?: ProjectDetailDisplay) {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(ProjectConfigurationForm, {
    mode: snapshot ? "view" : "create",
    snapshot,
  });
  app.use(i18n).use(Antd);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  await nextTick();
  return container;
}

/** 使用可见名称触发用户实际点击路径。 */
function clickButton(container: HTMLElement, name: string) {
  const buttons = [...container.querySelectorAll<HTMLButtonElement>("button")];
  (buttons.find((button) => button.textContent?.trim() === name) ??
    buttons.find((button) => button.textContent?.includes(name)))!.click();
}

describe("大模型创建表单协作", () => {
  it("类型卡片原位显示提示词，试标在预标注之后且不展示输入方式与SALT", async () => {
    const container = await mountForm();
    clickButton(container, "大模型");
    await nextTick();
    clickButton(container, "图像标注");
    await nextTick();
    await nextTick();
    expect(container.querySelectorAll(".llm-image-settings")).toHaveLength(3);
    expect(
      container.querySelector<HTMLTextAreaElement>("textarea")?.value,
    ).toContain("自动驾驶车载图像标注专家");
    expect(container.textContent).toContain("试标数量");
    const text = container.textContent ?? "";
    expect(text).not.toContain("输入方式");
    expect(text).not.toContain("抽帧间隔");
    expect(text).not.toContain("SALT自主学习");
    expect(text).not.toContain("按数据集顺序取前");
    expect(text.indexOf("开启试标")).toBeGreaterThan(
      text.indexOf("模型预标注"),
    );
    expect(text.indexOf("开启试标")).toBeGreaterThan(
      text.indexOf("5. 团队成员"),
    );
    const preAnnotation = container.querySelector<HTMLButtonElement>(
      '[aria-label="模型预标注"]',
    );
    expect(preAnnotation?.getAttribute("aria-checked")).toBe("true");
    const trial = [
      ...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    ].find((input) =>
      input.closest("label")?.textContent?.includes("开启试标"),
    )!;
    trial.click();
    await nextTick();
    await nextTick();
    expect(container.textContent).not.toContain("试标数量");
    trial.click();
    await nextTick();
    await nextTick();
    expect(container.textContent).toContain("试标数量");
    expect(
      container.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?.textContent,
    ).toContain("图像标注");
  });

  it("详情按固定模型和提示词快照回显大模型类型", async () => {
    const snapshot: ProjectDetailDisplay = {
      projectId: 1,
      projectCode: "PJ1",
      projectName: "已保存模型项目",
      projectStatus: "PROCESSING",
      projectDesc: "",
      projectType: "llm-image-annotation",
      annotationTypeId: 4,
      sceneId: 0,
      ownerUserId: 1,
      datasetId: 7,
      dataType: "IMAGE",
      dataCount: 1,
      batchSize: 100,
      deadline: "2027-01-31",
      startDate: "2027-01-01",
      iterationEnabled: false,
      llmImage: {
        ...createDefaultLlmConfig(),
        prompt: "已保存提示词",
        modelId: "saved",
        modelName: "保存时模型名称",
      },
    };
    const container = await mountForm(snapshot);
    expect(
      container.querySelector<HTMLTextAreaElement>("textarea")?.value,
    ).toBe("已保存提示词");
    expect(
      container.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?.textContent,
    ).toContain("图像标注");
    expect(container.textContent).not.toContain("视觉模型服务");
    expect(container.textContent).not.toContain("结果解析");
    expect(snapshot.llmImage?.prompt).toBe("已保存提示词");
  });
});
