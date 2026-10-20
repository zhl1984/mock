import { useMockFileStorage } from "@/test/mock-file-storage";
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

describe("项目标签模版", () => {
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

  it("图像项目只展示可引用的图像标签模版", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ProjectLabelTemplateStep, {
      mode: "create",
      modelValue: draft.labelTemplate,
      draft,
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

    const optionTexts = [
      ...document.body.querySelectorAll<HTMLElement>(
        ".ant-select-item-option-content",
      ),
    ].map((element) => element.textContent?.trim());
    expect(optionTexts).toEqual(["机动车标签模版"]);

    document.body
      .querySelector<HTMLElement>(".ant-select-item-option")
      ?.click();
    await nextTick();
    expect(
      container.querySelector(".ant-select-selection-item")?.textContent,
    ).toBe("机动车标签模版-已匹配模型标签");
    expect(
      container.querySelector(".project-label-template-model-hint"),
    ).toBeNull();
  });

  it("选择未匹配模型标签的模版时不显示提示", async () => {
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
    ).toBe("城市道路点云标注模版");
    expect(container.textContent).not.toContain("已匹配模型标签");
    expect(
      container.querySelector(".project-label-template-model-hint"),
    ).toBeNull();
  });
});
