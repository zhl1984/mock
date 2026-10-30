import { createApp, h, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { TaskWorkType } from "@/api/task";
import type { AnnotationTask } from "@/views/annotation-task/types";
import ReassignModal from "./ReassignModal.vue";

const { assign, getMembers, warning, error, success } = vi.hoisted(() => ({
  assign: vi.fn(),
  getMembers: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));
// 仅替换 message 弹出能力，其余组件保持真实实现以渲染下拉交互。
vi.mock("ant-design-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ant-design-vue")>();
  return { ...actual, message: { warning, error, success } };
});
vi.mock("@/api/task", () => ({ assignTaskApi: assign }));
vi.mock("@/api/project", () => ({ getProjectMembersApi: getMembers }));

const cleanups: Array<() => void> = [];
// 任务 ID 为数字编码；指派接口按数值路径参数提交，夹具使用数值字符串。
const task: AnnotationTask = {
  id: "9001",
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

/** 模拟先挂载再打开的流程，验证下拉选择、提交和成功、失败状态；任务类型缺省按标注任务。 */
async function mountModal(taskType?: TaskWorkType) {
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
        taskType,
        "onUpdate:open": (value: boolean) => {
          open.value = value;
        },
        onAssigned: assigned,
      }),
  });
  app.use(i18n);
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

/** 通过 mousedown 打开处理人下拉，等待下拉门户渲染完成。 */
async function openDropdown(container: HTMLElement) {
  container
    .querySelector<HTMLElement>(".ant-select-selector")
    ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await vi.waitFor(() =>
    expect(
      document.querySelectorAll(".ant-select-dropdown").length,
    ).toBeGreaterThan(0),
  );
}

/** 读取当前下拉中渲染的选项文案（选项仅在下拉打开后渲染）。 */
function getOptionTexts(): string[] {
  return [...document.querySelectorAll(".ant-select-item-option")].map(
    (option) => option.textContent?.trim() ?? "",
  );
}

/** 等待并点击下拉中可见文案对应的选项。 */
async function selectOption(text: string) {
  await vi.waitFor(() => expect(getOptionTexts()).toContain(text));
  const option = [
    ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
  ].find((element) => element.textContent?.trim() === text);
  expect(option).toBeDefined();
  option?.click();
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

describe("任务指派", () => {
  it("仅平铺当前项目标注员并按用户去重，提交用户 ID 后关闭并通知刷新", async () => {
    const { container, open, assigned } = await mountModal();
    expect(getMembers).toHaveBeenCalledExactlyOnceWith("PJ-1");
    expect(container.textContent).toContain("重新指派");
    expect(container.textContent).toContain("项目标注员成员");
    await openDropdown(container);
    expect(getOptionTexts()).toEqual(["原成员", "新成员"]);
    await selectOption("新成员");
    await settle();
    expect(
      container.querySelector(".ant-select-selection-item")?.textContent,
    ).toBe("新成员");
    clickText(container, "确定");
    await settle();
    expect(assign).toHaveBeenCalledExactlyOnceWith(9001, 2);
    expect(assigned).toHaveBeenCalledOnce();
    expect(open.value).toBe(false);
  });

  it("审核任务展示审核员文案并仅提供质检角色候选", async () => {
    const { container } = await mountModal("review");
    expect(container.textContent).toContain("项目审核员成员");
    expect(container.textContent).not.toContain("项目标注员成员");
    await openDropdown(container);
    // 质检成员按用户 ID 去重（接口存在同用户多条质检层级记录），标注员不出现。
    expect(getOptionTexts()).toEqual(["质检成员", "新成员"]);
  });

  it("按姓名搜索过滤选项，质检员搜索不到且无结果展示空态", async () => {
    const { container } = await mountModal();
    await openDropdown(container);
    const input = container.querySelector<HTMLInputElement>(
      "input.ant-select-selection-search-input",
    );
    expect(input).not.toBeNull();
    input!.value = "原成员";
    input!.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    expect(getOptionTexts()).toEqual(["原成员"]);
    input!.value = "质检成员";
    input!.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    expect(getOptionTexts()).toEqual([]);
    expect(container.textContent).toContain("暂无匹配的标注员");
  });

  it("当前处理人禁选，其他标注员仍可选择", async () => {
    const { container, currentTask } = await mountModal();
    currentTask.value = { ...task, annotatorId: 2, assigneeName: "新成员" };
    await settle();
    await openDropdown(container);
    const disabledOption = [
      ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ].find((element) => element.textContent?.trim() === "新成员");
    expect(disabledOption?.className).toContain(
      "ant-select-item-option-disabled",
    );
    disabledOption?.click();
    await settle();
    expect(container.querySelector(".ant-select-selection-item")).toBeNull();
    await selectOption("原成员");
    await nextTick();
    expect(
      container.querySelector(".ant-select-selection-item")?.textContent,
    ).toBe("原成员");
  });

  it("空选不请求，提示先选择处理人", async () => {
    const { container } = await mountModal();
    await settle();
    clickText(container, "确定");
    await settle();
    expect(warning).toHaveBeenCalledOnce();
    expect(assign).not.toHaveBeenCalled();
  });

  it("加载失败提示后可重新打开重试，姓名缺失显示占位符并可提交", async () => {
    getMembers.mockRejectedValueOnce(new Error("项目不存在"));
    const { container, open } = await mountModal();
    await settle();
    expect(error).toHaveBeenCalledWith("项目不存在");
    await openDropdown(container);
    expect(container.textContent).toContain("暂无匹配的标注员");
    open.value = false;
    await settle();
    getMembers.mockResolvedValueOnce([]);
    open.value = true;
    await settle();
    await openDropdown(container);
    expect(container.textContent).toContain("暂无匹配的标注员");
    open.value = false;
    await settle();
    getMembers.mockResolvedValueOnce([
      { id: 506, userId: 5, userName: null, memberRole: "ANNOTATOR" },
    ]);
    open.value = true;
    await settle();
    await selectOption("--");
    await nextTick();
    clickText(container, "确定");
    await settle();
    expect(assign).toHaveBeenCalledExactlyOnceWith(9001, 5);
  });

  it("后端失败保留选择，重试成功后才关闭刷新", async () => {
    assign.mockRejectedValueOnce(new Error("任务已完成"));
    const { container, open, assigned } = await mountModal();
    await settle();
    await openDropdown(container);
    await selectOption("新成员");
    await settle();
    clickText(container, "确定");
    await settle();
    expect(open.value).toBe(true);
    expect(
      container.querySelector(".ant-select-selection-item")?.textContent,
    ).toBe("新成员");
    expect(error).toHaveBeenCalledWith("任务已完成");
    expect(assigned).not.toHaveBeenCalled();
    clickText(container, "确定");
    await settle();
    expect(open.value).toBe(false);
    expect(assigned).toHaveBeenCalledOnce();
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
    await openDropdown(container);
    expect(getOptionTexts()).toEqual(["原成员", "新成员"]);
    open.value = false;
    await settle();
    open.value = true;
    await settle();
    expect(getMembers).toHaveBeenCalledTimes(3);
    expect(container.querySelector(".ant-select-selection-item")).toBeNull();
  });
});
