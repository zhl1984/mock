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

let dispose = () => {};

const draft: ProjectFormDraft = {
  basic: {
    projectName: "测试项目",
    projectDesc: "",
    dateRange: ["2027-01-01", "2027-01-31"],
    projectTypeCategory: "image",
    projectType: undefined,
  },
  members: { memberUserIds: [] },
  qualityPlan: { qualityPlanId: undefined },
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

async function mountBasicInfo(): Promise<{
  container: HTMLElement;
  exposed: ProjectStepExpose<ProjectBasicInfoForm>;
}> {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(ProjectBasicInfoStep, {
    mode: "create",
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
  it("在六个项目类型分类中切换对应选项", async () => {
    const { container } = await mountBasicInfo();

    expect(container.textContent).toContain("图像");
    expect(container.textContent).toContain("点云");
    expect(container.textContent).toContain("文本");
    expect(container.textContent).toContain("大模型");
    expect(container.textContent).toContain("音视频");
    expect(container.textContent).toContain("采集");
    expect(container.textContent).toContain("2D图像");
    expect(container.querySelectorAll(".project-type-card")).toHaveLength(7);

    button(container, "文本").click();
    await nextTick();

    expect(container.textContent).toContain("文本总结");
    expect(container.textContent).toContain("优质答案选择");
    expect(container.querySelectorAll(".project-type-card")).toHaveLength(8);
  });

  it("不显示负责人，并使用起止日期和描述文案", async () => {
    const { container } = await mountBasicInfo();

    expect(container.textContent).not.toContain("项目负责人");
    expect(container.textContent).toContain("起止日期");
    expect(container.textContent).toContain("描述");
    expect(container.querySelectorAll(".ant-picker-range")).toHaveLength(1);
  });

  it("必须选择项目类型后才能通过基础信息校验", async () => {
    const { container, exposed } = await mountBasicInfo();

    await expect(exposed.validate()).rejects.toBeDefined();
    expect(container.textContent).toContain("2D图像连续帧");
    button(container, "2D图像连续帧").click();
    await nextTick();

    await expect(exposed.validate()).resolves.toBeUndefined();
    expect(exposed.getForm()).toMatchObject({
      projectTypeCategory: "image",
      projectType: "image-sequence-2d",
    });
  });
});
