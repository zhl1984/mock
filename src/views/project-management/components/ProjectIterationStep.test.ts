import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/locales";
import ProjectIterationStep from "./ProjectIterationStep.vue";
import type {
  ProjectFormDraft,
  ProjectIterationForm,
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

afterEach(() => dispose());

describe("模型服务", () => {
  it("展示两个左对齐开关和对应功能提示", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ProjectIterationStep, {
      mode: "create",
      modelValue: draft.iteration,
      draft,
    });
    app.use(i18n).use(Antd);
    app.mount(container) as unknown as ProjectStepExpose<ProjectIterationForm>;
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();

    expect(container.querySelectorAll(".pis-switch-row")).toHaveLength(2);
    expect(container.querySelectorAll(".pis-help-icon")).toHaveLength(2);
    expect(container.textContent).toContain("模型预标注");
    expect(container.textContent).toContain("SALT自主学习");
    expect(container.querySelectorAll(".pis-switch-row__control")).toHaveLength(
      2,
    );
    expect(container.innerHTML).toContain(
      "开启模型预标注，标签模版中标签需与模型标签进行关联",
    );
    expect(container.innerHTML).toContain(
      "SALT自主学习，需向平台管理员申请授权",
    );
  });
});
