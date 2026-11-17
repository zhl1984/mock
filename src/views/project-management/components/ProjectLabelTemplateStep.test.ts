import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
/* eslint-disable vue/one-component-per-file */
import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import ProjectLabelTemplateStep from "./ProjectLabelTemplateStep.vue";
import type {
  ProjectFormDraft,
  ProjectLabelTemplateForm,
  ProjectStepExpose,
} from "../types";

const draft: ProjectFormDraft = {
  basic: {
    projectName: "",
    sceneType: undefined,
    projectDesc: "",
    dateRange: [],
    projectTypeCategory: "image",
    projectType: undefined,
  },
  dataSource: { datasetId: undefined, dataType: "", batchSize: 100 },
  labelTemplate: { labelTemplateId: undefined },
  members: {
    memberUserIds: [],
    annotatorUserId: undefined,
    reviewerUserIds: [],
  },
  qualityPlan: { qualityPlanId: undefined },
  iteration: {
    preAnnotationEnabled: false,
    iterationEnabled: false,
    iterationConfig: { targetAccuracy: 90, maxRounds: 5 },
  },
};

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

describe("项目标签模板", () => {
  it("大模型图像项目允许不选模板并提供图像兼容选项", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ProjectLabelTemplateStep, {
      mode: "create",
      modelValue: draft.labelTemplate,
      draft: {
        ...draft,
        basic: {
          ...draft.basic,
          projectTypeCategory: "large-model",
          projectType: "llm-image-annotation",
        },
      },
    });
    app.use(i18n).use(Antd);
    const exposed = app.mount(
      container,
    ) as unknown as ProjectStepExpose<ProjectLabelTemplateForm>;
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();
    await vi.waitFor(() =>
      expect(container.querySelector(".ant-select-disabled")).toBeNull(),
    );
    await expect(exposed.validate()).resolves.toBeUndefined();
    container
      .querySelector<HTMLElement>(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    await vi.waitFor(() =>
      expect(
        document.body.querySelector(".ant-select-item-option"),
      ).not.toBeNull(),
    );
    expect(
      document.body.querySelector(".ant-select-item-option")?.textContent,
    ).toContain("机动车标签模板");
  });

  it("大模型图像项目不能保留其他类型已选择的不兼容模板", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ProjectLabelTemplateStep, {
      mode: "create",
      modelValue: { labelTemplateId: "0004" },
      draft: {
        ...draft,
        basic: {
          ...draft.basic,
          projectTypeCategory: "large-model",
          projectType: "llm-image-annotation",
        },
      },
    });
    app.use(i18n).use(Antd);
    const exposed = app.mount(
      container,
    ) as unknown as ProjectStepExpose<ProjectLabelTemplateForm>;
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();
    await vi.waitFor(() =>
      expect(container.querySelector(".ant-select-disabled")).toBeNull(),
    );
    await expect(exposed.validate()).rejects.toBeDefined();
  });

  it("提供单选下拉并要求必选", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ProjectLabelTemplateStep, {
      mode: "create",
      modelValue: draft.labelTemplate,
      draft,
    });
    app.use(i18n).use(Antd);
    const exposed = app.mount(
      container,
    ) as unknown as ProjectStepExpose<ProjectLabelTemplateForm>;
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();

    expect(container.querySelectorAll(".ant-select")).toHaveLength(1);
    await expect(exposed.validate()).rejects.toBeDefined();
  });

  it("图像项目只展示可引用的图像标签模板", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ProjectLabelTemplateStep, {
      mode: "create",
      modelValue: draft.labelTemplate,
      draft,
    });
    app.use(i18n).use(Antd);
    const exposed = app.mount(
      container,
    ) as unknown as ProjectStepExpose<ProjectLabelTemplateForm>;
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();
    await vi.waitFor(() =>
      expect(container.querySelector(".ant-select-disabled")).toBeNull(),
    );

    container
      .querySelector<HTMLElement>(".ant-select-selector")
      ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    const optionTexts = [
      ...document.body.querySelectorAll<HTMLElement>(
        ".ant-select-item-option-content",
      ),
    ].map((element) => element.textContent?.trim());
    expect(optionTexts).toEqual(["机动车标签模板"]);

    document.body
      .querySelector<HTMLElement>(".ant-select-item-option")
      ?.click();
    await nextTick();
    expect(
      container.querySelector(".ant-select-selection-item")?.textContent,
    ).toBe("机动车标签模板-已匹配模型标签");
    expect(exposed.getSnapshot?.().labelTemplate).toEqual({
      id: "0001",
      name: "机动车标签模板",
      modelMatch: "yes",
    });
    expect(
      container.querySelector(".project-label-template-model-hint"),
    ).toBeNull();
  });

  it("图像分类的具身智能项目可选择测试模板并保持ID绑定", async () => {
    await writeTestMockRecord("label-template-mocks", [
      {
        id: "0008",
        name: "具身智能标签模板（测试）",
        category: "image",
        dataType: "embodied-ai",
        modelMatch: "no",
        createdBy: "系统管理员",
        description: "",
      },
    ]);
    const embodiedDraft = {
      ...draft,
      basic: { ...draft.basic, projectType: "embodied-ai" },
    };
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ProjectLabelTemplateStep, {
      mode: "create",
      modelValue: draft.labelTemplate,
      draft: embodiedDraft,
    });
    app.use(i18n).use(Antd);
    const exposed = app.mount(
      container,
    ) as unknown as ProjectStepExpose<ProjectLabelTemplateForm>;
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();
    await vi.waitFor(() =>
      expect(container.querySelector(".ant-select-disabled")).toBeNull(),
    );
    container
      .querySelector<HTMLElement>(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    await vi.waitFor(() =>
      expect(
        document.body.querySelector(".ant-select-item-option"),
      ).not.toBeNull(),
    );
    document.body
      .querySelector<HTMLElement>(".ant-select-item-option")!
      .click();
    await nextTick();
    expect(exposed.getForm().labelTemplateId).toBe("0008");
    expect(exposed.getSnapshot?.().labelTemplate).toMatchObject({
      id: "0008",
      name: "具身智能标签模板（测试）",
    });
  });

  it("选择未匹配模型标签的模板时不显示提示", async () => {
    const pointCloudDraft = {
      ...draft,
      basic: { ...draft.basic, projectTypeCategory: "point-cloud" as const },
    };
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ProjectLabelTemplateStep, {
      mode: "create",
      modelValue: pointCloudDraft.labelTemplate,
      draft: pointCloudDraft,
    });
    app.use(i18n).use(Antd);
    app.mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();
    await vi.waitFor(() =>
      expect(container.querySelector(".ant-select-disabled")).toBeNull(),
    );

    container
      .querySelector<HTMLElement>(".ant-select-selector")
      ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
    document.body
      .querySelector<HTMLElement>(".ant-select-item-option")
      ?.click();
    await nextTick();

    expect(
      container.querySelector(".ant-select-selection-item")?.textContent,
    ).toBe("城市道路点云标注模板");
    expect(container.textContent).not.toContain("已匹配模型标签");
    expect(
      container.querySelector(".project-label-template-model-hint"),
    ).toBeNull();
  });
});
