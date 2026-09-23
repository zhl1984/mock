import { createApp, nextTick } from "vue";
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

vi.mock("@/stores/member", () => ({ useMemberStore: () => memberStore }));

const draft: ProjectFormDraft = {
  basic: {
    projectName: "",
    projectDesc: "",
    dateRange: [],
    projectTypeCategory: "image",
    projectType: undefined,
  },
  dataSource: { datasetId: undefined, dataType: "", batchSize: 100 },
  members: { memberUserIds: [] },
  qualityPlan: { qualityPlanId: undefined },
  iteration: {
    preAnnotationEnabled: false,
    iterationEnabled: false,
    iterationConfig: { targetAccuracy: 90, maxRounds: 5 },
  },
};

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
  it("展示全部成员，不再区分标注员和质检员", async () => {
    const { container } = await mountMembers();

    expect(container.textContent).toContain("成员列表");
    expect(container.textContent).toContain("操作员甲");
    expect(container.textContent).toContain("操作员乙");
    expect(container.textContent).not.toContain("质检人员");
    expect(container.querySelectorAll(".pmc-tree")).toHaveLength(1);
  });
});
