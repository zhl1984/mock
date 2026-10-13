import { createApp, nextTick, reactive } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import ProjectMemberStep from "./ProjectMemberStep.vue";
import type {
  ProjectFormDraft,
  ProjectMemberForm,
  ProjectStepExpose,
} from "../types";

const memberStore = {
  initialize: vi.fn().mockResolvedValue(undefined),
  tree: [
    {
      key: 10,
      label: "项目组",
      nodeType: "group",
      group: { id: 10, groupName: "项目组" },
      children: [
        { key: 5, label: "操作员甲", nodeType: "member", member: {} },
        { key: 6, label: "操作员乙", nodeType: "member", member: {} },
      ],
    },
  ],
};

const qualityPlanStore = {
  qualityPlans: [
    { id: 8, name: "单节点方案", description: "", levelCount: 1 },
    { id: 9, name: "多节点方案", description: "", levelCount: 3 },
  ],
  initialize: vi.fn().mockResolvedValue(undefined),
};

vi.mock("@/stores/member", () => ({ useMemberStore: () => memberStore }));
vi.mock("@/stores/quality-plan", () => ({
  useQualityPlanStore: () => qualityPlanStore,
}));

const draft = reactive<ProjectFormDraft>({
  basic: {
    projectName: "",
    sceneType: undefined,
    projectDesc: "",
    dateRange: [],
    projectTypeCategory: "image",
    projectType: undefined,
  },
  dataSource: { datasetId: undefined, dataType: "", batchSize: 100 },
  members: {
    memberUserIds: [],
    annotatorUserId: undefined,
    reviewerUserIds: [],
  },
  qualityPlan: { qualityPlanId: 8 },
  iteration: {
    preAnnotationEnabled: false,
    iterationEnabled: false,
    iterationConfig: { targetAccuracy: 90, maxRounds: 5 },
  },
});

let dispose = () => {};

afterEach(() => {
  dispose();
  vi.clearAllMocks();
});

async function mountMembers() {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(ProjectMemberStep, {
    mode: "create",
    modelValue: draft.members,
    draft,
  });
  app.use(i18n).use(Antd);
  const exposed = app.mount(
    container,
  ) as unknown as ProjectStepExpose<ProjectMemberForm>;
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
  return { container, exposed };
}

describe("项目成员列表", () => {
  it("默认展示标注员和一审审核员成员选择控件，不展示下拉框", async () => {
    const { container } = await mountMembers();

    expect(container.querySelectorAll(".pmc-role-select")).toHaveLength(0);
    expect(container.querySelectorAll(".ant-select")).toHaveLength(0);
    expect(container.querySelectorAll(".pmc-role-tree")).toHaveLength(2);
    expect(
      container.querySelectorAll(".pmc-role-selectors--horizontal"),
    ).toHaveLength(1);
    expect(container.querySelectorAll(".pmc-tree")).toHaveLength(0);
    expect(container.querySelectorAll(".pmc-role-label")).toHaveLength(2);
    expect(
      container.querySelectorAll(".pmc-member-picker__title"),
    ).toHaveLength(2);
    expect(
      [...container.querySelectorAll(".pmc-member-picker__title")].every(
        (element) => element.textContent?.trim() === "成员列表",
      ),
    ).toBe(true);
    expect(container.textContent).toContain("标注员");
    expect(container.textContent).toContain("一审审核员");
    expect(container.textContent).not.toContain("团队成员");
    expect(container.textContent).not.toContain("为项目选择参与人员");
    expect(container.textContent).not.toContain("角色成员");
  });

  it("质检方案包含多个审核节点时追加对应审核员成员选择控件", async () => {
    const { container } = await mountMembers();

    draft.qualityPlan.qualityPlanId = 9;
    await nextTick();

    expect(container.querySelectorAll(".pmc-role-select")).toHaveLength(0);
    expect(container.querySelectorAll(".ant-select")).toHaveLength(0);
    expect(container.querySelectorAll(".pmc-role-tree")).toHaveLength(4);
    expect(
      container.querySelectorAll(".pmc-role-selectors--horizontal"),
    ).toHaveLength(1);
    expect(container.querySelectorAll(".pmc-tree")).toHaveLength(0);
    expect(container.querySelectorAll(".pmc-role-label")).toHaveLength(4);
    expect(
      container.querySelectorAll(".pmc-member-picker__title"),
    ).toHaveLength(4);
    expect(container.textContent).toContain("一审审核员");
    expect(container.textContent).toContain("二审审核员");
    expect(container.textContent).toContain("三审审核员");
  });

  it("角色成员控件展示全部成员，不再保留额外通用成员树", async () => {
    const { container } = await mountMembers();

    expect(container.textContent).toContain("成员列表");
    expect(container.textContent).toContain("操作员甲");
    expect(container.textContent).toContain("操作员乙");
    expect(container.textContent).not.toContain("质检人员");
    expect(container.querySelectorAll(".pmc-tree")).toHaveLength(0);
  });
});
