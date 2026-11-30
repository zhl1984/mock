import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import ProjectBasicInfoStep from "./ProjectBasicInfoStep.vue";
import type {
  ProjectBasicInfoForm,
  ProjectFormDraft,
  ProjectStepExpose,
} from "../types";

const { projectRouterPush, getScenes } = vi.hoisted(() => ({
  projectRouterPush: vi.fn(),
  getScenes: vi.fn(),
}));
vi.mock("vue-router", () => ({
  useRouter: () => ({ push: projectRouterPush }),
}));
vi.mock("@/api/scenario-design", () => ({
  getScenarioDesignListApi: getScenes,
}));
import { PROJECT_TYPE_CATEGORIES } from "../project-type-options";
let dispose = () => {};

const draft: ProjectFormDraft = {
  basic: {
    projectName: "测试项目",
    sceneType: undefined,
    projectDesc: "",
    dateRange: ["2027-01-01", "2027-01-31"],
    projectTypeCategory: "image",
    projectType: undefined,
  },
  members: {
    memberUserIds: [],
    annotatorUserId: undefined,
    reviewerUserIds: [],
  },
  qualityPlan: { qualityPlanId: undefined },
  labelTemplate: { labelTemplateId: undefined },
  dataSource: {
    datasetId: undefined,
    dataType: "",
    batchSize: 100,
  },
  iteration: {
    preAnnotationEnabled: false,
    iterationEnabled: false,
    iterationConfig: { targetAccuracy: 90, maxRounds: 5 },
  },
};

async function mountBasicInfo(
  mode: "create" | "view" = "create",
  editable = false,
): Promise<{
  container: HTMLElement;
  exposed: ProjectStepExpose<ProjectBasicInfoForm>;
}> {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(ProjectBasicInfoStep, {
    mode,
    editable,
    modelValue: draft.basic,
    draft,
  });
  app.use(i18n).use(Antd);
  const exposed = app.mount(
    container,
  ) as unknown as ProjectStepExpose<ProjectBasicInfoForm>;
  dispose = () => {
    app.unmount();
    container.remove();
    document
      .querySelectorAll(".ant-select-dropdown")
      .forEach((x) => x.remove());
  };
  await nextTick();
  await Promise.resolve();
  return { container, exposed };
}

function button(container: HTMLElement, name: string): HTMLButtonElement {
  const buttons = [...container.querySelectorAll<HTMLButtonElement>("button")];
  return (buttons.find((item) => item.textContent?.trim() === name) ??
    buttons.find((item) => item.textContent?.includes(name)))!;
}

beforeEach(() => {
  getScenes.mockReset();
  getScenes.mockResolvedValue([
    { id: 11, name: "自动驾驶" },
    { id: 22, name: "治安防控" },
  ]);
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

describe("项目基础信息", () => {
  it("在图像分类选择具身智能，分类值仍为image", async () => {
    const { container, exposed } = await mountBasicInfo();
    expect(
      [...container.querySelectorAll('[role="tab"]')].map((tab) =>
        tab.textContent?.trim(),
      ),
    ).toEqual(["图像", "点云", "文本", "大模型", "音视频", "数据采集"]);
    button(container, "具身智能").click();
    await nextTick();
    expect(exposed.getForm()).toMatchObject({
      projectTypeCategory: "image",
      projectType: "embodied-ai",
    });
  });

  it("详情只校验日期且拒绝倒序日期，不要求补齐锁定字段", async () => {
    const originalRange = draft.basic.dateRange;
    const originalType = draft.basic.projectType;
    const originalScene = draft.basic.sceneType;
    try {
      draft.basic.projectType = undefined;
      draft.basic.sceneType = undefined;
      draft.basic.dateRange = ["2027-01-01", "2027-01-31"];
      let mounted = await mountBasicInfo("view", true);
      await expect(mounted.exposed.validate()).resolves.toBeUndefined();
      dispose();
      draft.basic.dateRange = ["2027-02-01", "2027-01-31"];
      mounted = await mountBasicInfo("view", true);
      await expect(mounted.exposed.validate()).rejects.toMatchObject({
        errorFields: [expect.objectContaining({ name: ["dateRange"] })],
      });
    } finally {
      draft.basic.dateRange = originalRange;
      draft.basic.projectType = originalType;
      draft.basic.sceneType = originalScene;
    }
  });

  it("在六个项目类型分类中切换对应选项", async () => {
    const { container } = await mountBasicInfo();

    expect(container.textContent).toContain("图像");
    expect(container.textContent).toContain("点云");
    expect(container.textContent).toContain("文本");
    expect(container.textContent).toContain("大模型");
    expect(container.textContent).toContain("音视频");
    expect(container.textContent).toContain("数据采集");
    expect(container.textContent).toContain("2D图像");
    expect(container.textContent).toContain("CT医学影像");
    expect(container.textContent).toContain(
      "支持医学DICOM影像的多层级数据连续标注",
    );
    expect(container.querySelectorAll(".project-type-card")).toHaveLength(7);
    expect(container.textContent).not.toContain("2D图像v2");
    expect(container.textContent).not.toContain("2D图像连续帧V2");
    expect(
      container
        .querySelector(".project-type-options-panel")
        ?.classList.contains("is-fixed-height"),
    ).toBe(true);
    expect(
      container.querySelectorAll(
        ".project-type-card button, .project-type-card a",
      ),
    ).toHaveLength(0);

    button(container, "文本").click();
    await nextTick();

    expect(container.textContent).toContain("文本总结");
    expect(container.textContent).toContain("优质答案选择");
    expect(container.querySelectorAll(".project-type-card")).toHaveLength(8);
  });

  it("在项目名称后展示场景类型下拉单选并保持指定顺序", async () => {
    const { container, exposed } = await mountBasicInfo();
    const expectedOptions = ["自动驾驶", "治安防控"];
    expect(getScenes).toHaveBeenCalledTimes(1);
    const text = container.textContent ?? "";

    expect(text.indexOf("场景类型")).toBeGreaterThan(text.indexOf("项目名称"));
    expect(text.indexOf("项目类型")).toBeGreaterThan(text.indexOf("场景类型"));
    expect(container.querySelector(".scene-type-select")).toBeTruthy();
    expect(container.querySelectorAll(".scene-type-option")).toHaveLength(0);

    const selector = container.querySelector<HTMLElement>(
      ".scene-type-select .ant-select-selector",
    )!;
    selector.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();

    const options = [
      ...document.body.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ];
    expect(options.map((item) => item.textContent?.trim())).toEqual(
      expectedOptions,
    );
    options.find((item) => item.textContent?.trim() === "治安防控")!.click();
    await nextTick();

    expect(exposed.getForm()).toMatchObject({ sceneType: "治安防控" });
  });

  it("场景读取失败可重试，空列表不会补回固定选项", async () => {
    getScenes.mockRejectedValueOnce(new Error("场景接口失败"));
    const { container } = await mountBasicInfo();
    await vi.waitFor(() =>
      expect(container.textContent).toContain("场景列表加载失败"),
    );
    getScenes.mockResolvedValueOnce([]);
    button(
      container,
      i18n.global.t("projectManagement.createPage.retry"),
    ).click();
    await vi.waitFor(() => expect(getScenes).toHaveBeenCalledTimes(2));
    await nextTick();
    expect(container.textContent).not.toContain("场景列表加载失败");
    container
      .querySelector<HTMLElement>(".scene-type-select .ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    expect(document.querySelectorAll(".ant-select-item-option")).toHaveLength(
      0,
    );
  });

  it("重新打开读取最新场景，详情保留历史名称且不请求当前列表", async () => {
    getScenes.mockResolvedValueOnce([{ id: 99, name: "新增场景" }]);
    let mounted = await mountBasicInfo();
    expect(getScenes).toHaveBeenCalledTimes(1);
    dispose();
    getScenes.mockResolvedValueOnce([{ id: 99, name: "已改名场景" }]);
    mounted = await mountBasicInfo();
    mounted.container
      .querySelector<HTMLElement>(".scene-type-select .ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    expect(
      [...document.querySelectorAll(".ant-select-item-option")].map((x) =>
        x.textContent?.trim(),
      ),
    ).toEqual(["已改名场景"]);
    dispose();
    const original = draft.basic.sceneType;
    draft.basic.sceneType = "历史已删除场景";
    try {
      mounted = await mountBasicInfo("view");
      expect(
        mounted.container.querySelector(".scene-type-select")?.textContent,
      ).toContain("历史已删除场景");
      expect(getScenes).toHaveBeenCalledTimes(2);
    } finally {
      draft.basic.sceneType = original;
    }
  });

  it("不显示负责人，并使用起止日期和描述文案", async () => {
    const { container } = await mountBasicInfo();

    expect(container.textContent).not.toContain("项目负责人");
    expect(container.textContent).toContain("起止日期");
    expect(container.textContent).toContain("描述");
    expect(container.querySelectorAll(".ant-picker-range")).toHaveLength(1);
  });

  it("必须选择场景类型和项目类型后才能通过基础信息校验", async () => {
    const { container, exposed } = await mountBasicInfo();

    await expect(exposed.validate()).rejects.toBeDefined();
    expect(container.textContent).toContain("2D图像连续帧");
    button(container, "2D图像连续帧").click();
    await nextTick();

    await expect(exposed.validate()).rejects.toMatchObject({
      errorFields: [
        expect.objectContaining({
          name: ["sceneType"],
          errors: ["请选择场景类型"],
        }),
      ],
    });
    const selector = container.querySelector<HTMLElement>(
      ".scene-type-select .ant-select-selector",
    )!;
    selector.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    document.body
      .querySelector<HTMLElement>(".ant-select-item-option")!
      .click();
    await nextTick();

    await expect(exposed.validate()).resolves.toBeUndefined();
    expect(exposed.getForm()).toMatchObject({
      sceneType: "自动驾驶",
      projectTypeCategory: "image",
      projectType: "image-sequence-2d",
    });
  });
});

// 新类型仅属于项目创建流程，不能泄漏到复用的传统模板和设计器目录。
describe("多模态项目入口隔离", () => {
  it("选择图像标注保留原创建表单并同步类型", async () => {
    const { container, exposed } = await mountBasicInfo();
    projectRouterPush.mockClear();
    button(container, "大模型").click();
    await nextTick();
    button(container, "图像标注").click();
    await nextTick();
    expect(exposed.getForm().projectType).toBe("llm-image-annotation");
    expect(projectRouterPush).not.toHaveBeenCalled();
  });
  it("传统模板和模型共享目录不包含多模态项目专属入口", () => {
    expect(
      PROJECT_TYPE_CATEGORIES.flatMap((category) =>
        category.options.map((option) => option.value),
      ),
    ).not.toContain("large-model-image");
  });
});
