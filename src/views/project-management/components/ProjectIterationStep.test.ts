import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { embodiedProjectDesignSeed } from "@/api/project-design-seed";
import ProjectIterationStep from "./ProjectIterationStep.vue";
import type {
  ProjectFormDraft,
  ProjectIterationForm,
  ProjectModalMode,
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
let dispose = () => {};
beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
});
afterEach(() => {
  dispose();
  vi.unstubAllGlobals();
});

/** 使用真实控件验证开关依赖及暴露给父级的提交配置。 */
function mountIteration(
  mode: ProjectModalMode = "create",
  initial = draft.iteration,
) {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(ProjectIterationStep, {
    mode,
    modelValue: initial,
    draft,
    snapshot: { ...embodiedProjectDesignSeed, preAnnotationEnabled: false },
  });
  app.use(i18n).use(Antd);
  const exposed = app.mount(
    container,
  ) as unknown as ProjectStepExpose<ProjectIterationForm>;
  dispose = () => {
    app.unmount();
    container.remove();
  };
  const preAnnotation = container.querySelector<HTMLButtonElement>(
    'button[aria-label="模型预标注"]',
  )!;
  const salt = container.querySelector<HTMLButtonElement>(
    'button[aria-label="SALT自主学习"]',
  )!;
  return { container, exposed, preAnnotation, salt };
}

describe("模型服务", () => {
  it("回填开启的 SALT 时补齐预标注依赖，查看态开关保持禁用", () => {
    const { exposed, preAnnotation, salt } = mountIteration("view", {
      ...draft.iteration,
      iterationEnabled: true,
      preAnnotationEnabled: false,
    });
    expect(exposed.getForm()).toMatchObject({
      iterationEnabled: true,
      preAnnotationEnabled: true,
    });
    expect(preAnnotation.disabled).toBe(true);
    expect(salt.disabled).toBe(true);
  });

  it("SALT 自动开启并锁定预标注，关闭 SALT 后预标注可独立关闭和开启", async () => {
    const { exposed, preAnnotation, salt } = mountIteration();
    salt.click();
    await nextTick();
    expect(exposed.getForm()).toMatchObject({
      iterationEnabled: true,
      preAnnotationEnabled: true,
    });
    expect(preAnnotation.getAttribute("aria-checked")).toBe("true");
    expect(preAnnotation.disabled).toBe(true);
    salt.click();
    await nextTick();
    expect(preAnnotation.disabled).toBe(false);
    expect(exposed.getForm()).toMatchObject({
      iterationEnabled: false,
      preAnnotationEnabled: true,
    });
    preAnnotation.click();
    await nextTick();
    expect(exposed.getForm()).toMatchObject({
      iterationEnabled: false,
      preAnnotationEnabled: false,
    });
    preAnnotation.click();
    await nextTick();
    expect(exposed.getForm()).toMatchObject({
      iterationEnabled: false,
      preAnnotationEnabled: true,
    });
  });

  it("展示两个开关和对应功能提示", () => {
    const { container, preAnnotation, salt } = mountIteration();
    expect(container.textContent).toContain("模型预标注");
    expect(container.textContent).toContain("SALT自主学习");
    expect(preAnnotation.getAttribute("aria-checked")).toBe("false");
    expect(salt.getAttribute("aria-checked")).toBe("false");
    expect(
      container.querySelector(
        '[aria-label="开启模型预标注，标签模版中标签需与模型标签进行关联"]',
      ),
    ).not.toBeNull();
    expect(
      container.querySelector(
        '[aria-label="SALT自主学习，需向平台管理员申请授权"]',
      ),
    ).not.toBeNull();
  });
});
