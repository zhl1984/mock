import { createApp, h, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { AnnotationTask } from "@/views/annotation-task/types";
import ReassignModal from "./ReassignModal.vue";
import FormHeader from "@/components/Form/FormHeader.vue";

const { assign, getGroups, warning, error, success } = vi.hoisted(() => ({
  assign: vi.fn(),
  getGroups: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));
vi.mock("@/api/annotation-task", () => ({ assignAnnotationTaskApi: assign }));
vi.mock("@/api/member-management", () => ({ getWorkGroupListApi: getGroups }));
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

/** 挂载真实 Ant Design 弹窗，验证组件事件、异步状态与关闭门禁。 */
function mountModal() {
  const open = ref(true);
  const currentTask = ref({ ...task });
  const assigned = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const container = document.body;
  const app = createApp({
    render: () =>
      h(ReassignModal, {
        open: open.value,
        task: currentTask.value,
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
  return { container, open, currentTask, assigned };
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
  getGroups.mockResolvedValue([
    {
      id: 10,
      groupName: "标注组",
      groupType: "ANNOTATION",
      memberCount: 2,
      members: [
        { id: 1, userName: "原成员", roleName: "标注员" },
        { id: 2, userName: "新成员", roleName: "标注员" },
      ],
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
  it("空选、同人和组节点不请求", async () => {
    const { container } = mountModal();
    await settle();
    clickText(container, "确认指派");
    await selectMember(container, "标注组");
    await nextTick();
    clickText(container, "确认指派");
    await selectMember(container, "原成员");
    await nextTick();
    clickText(container, "确认指派");
    expect(assign).not.toHaveBeenCalled();
  });

  it("提交只发一次并锁定关闭，接受 null 成功结果", async () => {
    let resolveRequest: (value: null) => void = () => undefined;
    assign.mockImplementation(
      () =>
        new Promise<null>((resolve) => {
          resolveRequest = resolve;
        }),
    );
    const { container, open, assigned } = mountModal();
    await settle();
    await selectMember(container, "新成员");
    await nextTick();
    clickText(container, "确认指派");
    clickText(container, "确认指派");
    await nextTick();
    expect(assign).toHaveBeenCalledExactlyOnceWith("T-1", 2);
    expect(container.querySelector(".ant-modal-close")).toBeNull();
    clickText(container, "取消");
    container.querySelector<HTMLElement>(".ant-modal-wrap")?.click();
    container.querySelector<HTMLElement>(".ant-modal-wrap")?.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        keyCode: 27,
        bubbles: true,
      }),
    );
    expect(open.value).toBe(true);
    resolveRequest(null);
    await settle();
    expect(open.value).toBe(false);
    expect(assigned).toHaveBeenCalledOnce();
  });

  it("后端失败保留选择，重试成功后才关闭刷新", async () => {
    assign.mockRejectedValueOnce(new Error("任务已完成"));
    const { container, open, assigned } = mountModal();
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

  it("已完成任务在提交函数中拦截，含同帧状态变更", async () => {
    const { container, currentTask } = mountModal();
    await settle();
    await selectMember(container, "新成员");
    await nextTick();
    // 原任务对象原地更新后按钮尚未重渲染，处理函数仍需检查状态。
    currentTask.value.status = "completed";
    clickText(container, "确认指派");
    expect(assign).not.toHaveBeenCalled();
  });

  it("手动收起有效，重新打开清空选择和搜索且复用成功候选", async () => {
    const { container, open } = mountModal();
    await settle();
    await selectMember(container, "新成员");
    container.querySelector<HTMLElement>(".ant-tree-switcher_open")?.click();
    await settle();
    expect(container.querySelector(".ant-tree-switcher_close")).not.toBeNull();
    const input = container.querySelector("input");
    if (input) {
      input.value = "新成员";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    await nextTick();
    clickText(container, "取消");
    await settle();
    open.value = true;
    await settle();
    expect(container.querySelector(".ant-tree-node-selected")).toBeNull();
    expect(container.querySelector("input")?.value).toBe("");
    expect(getGroups).toHaveBeenCalledExactlyOnceWith({
      groupType: "ANNOTATION",
    });
  });

  it("加载失败显示重试入口且重试后可选择成员", async () => {
    getGroups.mockRejectedValueOnce(new Error("加载失败"));
    const { container } = mountModal();
    await settle();
    clickText(container, "重试");
    await settle();
    expect(getGroups).toHaveBeenCalledTimes(2);
    await selectMember(container, "新成员");
  });
});
