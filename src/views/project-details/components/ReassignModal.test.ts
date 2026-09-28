import { createApp, h, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { AnnotationTask } from "@/views/annotation-task/types";
import ReassignModal from "./ReassignModal.vue";
import FormHeader from "@/components/Form/FormHeader.vue";

const { assign, getMembers, warning, error, success } = vi.hoisted(() => ({
  assign: vi.fn(),
  getMembers: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));
vi.mock("@/api/annotation-task", () => ({ assignAnnotationTaskApi: assign }));
vi.mock("@/api/project", () => ({ getProjectMembersApi: getMembers }));
vi.mock("ant-design-vue", () => ({ message: { warning, error, success } }));

const cleanups: Array<() => void> = [];
const task: AnnotationTask = {
  id: "T-1",
  displayName: "测试任务",
  annotatorId: 1,
  assigneeName: "原成员",
  status: "annotating",
  sampleCount: 10,
};

/** 等待 Vue 更新和 API Promise 完成，测试用户可观察的状态变化。 */
async function settle() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 30));
}

/** 模拟原有先挂载再打开的流程，验证单人指派和成功、失败状态。 */
async function mountModal() {
  const open = ref(false);
  const currentTask = ref({ ...task });
  const projectCode = ref("PJ-1");
  const assigned = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const container = document.body;
  const app = createApp({
    render: () =>
      h(ReassignModal, {
        open: open.value,
        task: currentTask.value,
        projectCode: projectCode.value,
        "onUpdate:open": (value: boolean) => {
          open.value = value;
        },
        onAssigned: assigned,
      }),
  });
  app.use(i18n);
  app.component("DmAppFormHeader", FormHeader);
  app.mount(host);
  cleanups.push(() => app.unmount());
  await nextTick();
  open.value = true;
  await settle();
  return { container, open, currentTask, projectCode, assigned };
}

/** 根据可见文案操作按钮，避免依赖组件内部函数。 */
function clickText(container: HTMLElement, text: string) {
  const button = [...container.querySelectorAll("button")].find(
    (element) => element.textContent?.replace(/\s/g, "") === text,
  );
  expect(button).toBeDefined();
  button?.click();
}

beforeEach(() => {
  vi.resetAllMocks();
  getMembers.mockResolvedValue([
    {
      id: 501,
      userId: 1,
      userName: "原成员",
      memberRole: "ANNOTATOR",
      qaLevel: null,
      groupId: 10,
    },
    {
      id: 502,
      userId: 2,
      userName: "新成员",
      memberRole: "ANNOTATOR",
      qaLevel: null,
      groupId: 10,
    },
    {
      id: 503,
      userId: 3,
      userName: "质检成员",
      memberRole: "QUALITY",
      qaLevel: 1,
      groupId: 20,
    },
    {
      id: 504,
      userId: 3,
      userName: "质检成员",
      memberRole: "QUALITY",
      qaLevel: 2,
      groupId: 20,
    },
    {
      id: 505,
      userId: 2,
      userName: "新成员",
      memberRole: "QUALITY",
      qaLevel: 1,
      groupId: 20,
    },
  ]);
  assign.mockResolvedValue(null);
});
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

/** 点击原生成员树的真实节点。 */
async function selectMember(container: HTMLElement, name: string) {
  await vi.waitFor(() =>
    expect(
      [...container.querySelectorAll(".ant-tree-node-content-wrapper")].some(
        (element) => element.textContent?.trim() === name,
      ),
    ).toBe(true),
  );
  const node = [
    ...container.querySelectorAll<HTMLElement>(
      ".ant-tree-node-content-wrapper",
    ),
  ].find((element) => element.textContent?.trim() === name);
  expect(node).toBeDefined();
  node?.click();
}

describe("任务指派", () => {
  it("仅平铺当前项目标注员并显示任务名称，提交用户 ID", async () => {
    const { container } = await mountModal();
    expect(getMembers).toHaveBeenCalledExactlyOnceWith("PJ-1");
    expect(
      [...container.querySelectorAll(".ant-tree-title")].map(
        (node) => node.textContent,
      ),
    ).toEqual(["原成员", "新成员"]);
    expect(container.textContent).toContain("为「测试任务」选择处理人");
    await selectMember(container, "新成员");
    await nextTick();
    clickText(container, "确认指派");
    await settle();
    expect(assign).toHaveBeenCalledExactlyOnceWith("T-1", 2);
  });

  it("按姓名搜索标注员，不能搜索出质检员", async () => {
    const { container } = await mountModal();
    const input = container.querySelector<HTMLInputElement>("input.ant-input");
    expect(input).not.toBeNull();
    input!.value = "原成员";
    input!.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    expect(
      [...container.querySelectorAll(".ant-tree-title")].map(
        (node) => node.textContent,
      ),
    ).toEqual(["原成员"]);
    input!.value = "质检成员";
    input!.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    expect(container.textContent).toContain("暂无匹配的标注员");
    expect(container.querySelectorAll(".ant-tree-title")).toHaveLength(0);
  });

  it("重复标注关系按用户去重，只有质检成员时显示空态", async () => {
    getMembers.mockResolvedValueOnce([
      { id: 501, userId: 2, userName: "新成员", memberRole: "ANNOTATOR" },
      { id: 502, userId: 2, userName: "新成员", memberRole: "ANNOTATOR" },
    ]);
    const { container, open } = await mountModal();
    expect(container.querySelectorAll(".ant-tree-title")).toHaveLength(1);
    open.value = false;
    await settle();
    getMembers.mockResolvedValueOnce([
      { id: 503, userId: 3, userName: "质检成员", memberRole: "QUALITY" },
    ]);
    open.value = true;
    await settle();
    expect(container.querySelectorAll(".ant-tree-title")).toHaveLength(0);
    expect(container.textContent).toContain("暂无匹配的标注员");
    clickText(container, "确认指派");
    expect(assign).not.toHaveBeenCalled();
  });

  it("重新打开刷新成员，项目切换后忽略旧请求结果", async () => {
    let resolveOld: (value: unknown[]) => void = () => {};
    getMembers.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    );
    const { container, projectCode, open } = await mountModal();
    projectCode.value = "PJ-2";
    await settle();
    expect(getMembers).toHaveBeenLastCalledWith("PJ-2");
    resolveOld([
      { id: 999, userId: 9, userName: "旧项目成员", memberRole: "ANNOTATOR" },
    ]);
    await settle();
    expect(container.textContent).not.toContain("旧项目成员");
    await selectMember(container, "新成员");
    open.value = false;
    await settle();
    open.value = true;
    await settle();
    expect(getMembers).toHaveBeenCalledTimes(3);
    expect(container.querySelector(".ant-tree-node-selected")).toBeNull();
  });

  it("空列表和可空姓名可以正常展示，加载失败可重新打开重试", async () => {
    getMembers.mockRejectedValueOnce(new Error("项目不存在"));
    const { container, open } = await mountModal();
    expect(error).toHaveBeenCalledWith("项目不存在");
    expect(container.textContent).toContain("暂无匹配的标注员");
    open.value = false;
    await settle();
    getMembers.mockResolvedValueOnce([]);
    open.value = true;
    await settle();
    expect(container.textContent).toContain("暂无匹配的标注员");
    open.value = false;
    await settle();
    getMembers.mockResolvedValueOnce([
      { id: 501, userId: 2, userName: null, memberRole: "ANNOTATOR" },
    ]);
    open.value = true;
    await settle();
    await selectMember(container, "--");
    await nextTick();
    clickText(container, "确认指派");
    await settle();
    expect(assign).toHaveBeenCalledExactlyOnceWith("T-1", 2);
  });

  it("当前处理人禁选，其他标注员仍可选择", async () => {
    const { container, currentTask } = await mountModal();
    currentTask.value = { ...task, annotatorId: 2, assigneeName: "新成员" };
    await settle();
    const nodes = [
      ...container.querySelectorAll<HTMLElement>(
        ".ant-tree-node-content-wrapper",
      ),
    ].filter((node) => node.textContent === "新成员");
    expect(nodes).toHaveLength(1);
    for (const node of nodes) {
      expect(node.closest(".ant-tree-treenode-disabled")).not.toBeNull();
      node.click();
      await nextTick();
      expect(container.querySelector(".ant-tree-node-selected")).toBeNull();
    }
    await selectMember(container, "原成员");
    await nextTick();
    expect(
      container.querySelector(".ant-tree-node-selected")?.textContent,
    ).toBe("原成员");
  });

  it("空选和当前处理人不请求", async () => {
    const { container } = await mountModal();
    await settle();
    clickText(container, "确认指派");
    await selectMember(container, "原成员");
    await nextTick();
    expect(container.querySelector(".ant-tree-node-selected")).toBeNull();
    clickText(container, "确认指派");
    expect(assign).not.toHaveBeenCalled();
  });

  it("单人指派接受 null 成功结果并通知刷新、关闭", async () => {
    const { container, open, assigned } = await mountModal();
    await selectMember(container, "新成员");
    await nextTick();
    clickText(container, "确认指派");
    await settle();
    expect(assign).toHaveBeenCalledExactlyOnceWith("T-1", 2);
    expect(assigned).toHaveBeenCalledOnce();
    expect(open.value).toBe(false);
  });

  it("后端失败保留选择，重试成功后才关闭刷新", async () => {
    assign.mockRejectedValueOnce(new Error("任务已完成"));
    const { container, open, assigned } = await mountModal();
    await settle();
    await selectMember(container, "新成员");
    await nextTick();
    clickText(container, "确认指派");
    await settle();
    expect(open.value).toBe(true);
    expect(
      container.querySelector(".ant-tree-node-selected")?.textContent,
    ).toBe("新成员");
    expect(error).toHaveBeenCalledWith("任务已完成");
    expect(assigned).not.toHaveBeenCalled();
    clickText(container, "确认指派");
    await settle();
    expect(open.value).toBe(false);
  });
});
