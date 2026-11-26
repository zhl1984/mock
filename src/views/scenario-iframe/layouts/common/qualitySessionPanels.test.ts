import { createApp, h, nextTick, reactive } from "vue";
import Antd, { message } from "ant-design-vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import QualityPanel from "./QualityPanel.vue";
import QcHistory from "./QcHistory.vue";
import type {
  QualityDataSource,
  QualitySession,
  QualitySessionRecord,
} from "./qualitySession";

const route = vi.hoisted(() => ({
  params: { itemId: "item" },
  query: { taskMode: "QUALITY", itemMode: "1" },
}));
vi.mock("vue-router", async (original) => ({
  ...(await original<typeof import("vue-router")>()),
  useRoute: () => route,
}));
// 测试直接加载真实模板，避免把异步代码分包的下载时机作为业务行为。
vi.mock("../../templates", async () => ({
  SCENARIO_TEMPLATE_COMPONENTS: {
    qc: (await import("../../templates/QcForm.vue")).default,
    "qc-history": (await import("../../templates/QcHistory.vue")).default,
  },
}));
const cleanups: Array<() => void> = [];
const session: QualitySession = {
  sessionId: "s1",
  taskId: "task",
  itemId: "item",
  itemName: "样本一",
  qualityTaskId: "mock-task",
  dataSource: "mock",
  canCreate: true,
  target: {
    scope: "OBJECT",
    objectId: "runtime-a",
    objectName: "对象 A",
    annotationIds: ["runtime-a"],
  },
};
const record: QualitySessionRecord = {
  ...session,
  target: session.target!,
  qcId: "mock-q1",
  content: "边界需要调整",
  severity: "MUST_FIX",
  createdAt: "2026-10-27T10:00:00Z",
  reviewerName: "Mock 质检员",
  annotationId: "runtime-a",
  location: { itemId: "item", frameId: "frame", runtimeObjectId: "runtime-a" },
};

/** 挂载真实公共 Panel 和模板，断言用户输入与可见状态而非源码结构。 */
function mount(
  history: boolean,
  props: Record<string, unknown>,
  withActions = true,
) {
  const state = reactive(props);
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp({
    render: () =>
      h(
        history ? QcHistory : QualityPanel,
        state,
        history || !withActions
          ? undefined
          : {
              // 调用方自行渲染操作区，仍通过公共能力验证校验、权限和防重。
              actions: ({
                save,
                canSave,
              }: {
                save: () => Promise<void>;
                canSave: boolean;
              }) => h("button", { disabled: !canSave, onClick: save }, "保存"),
            },
      ),
  });
  app.use(Antd).use(i18n).mount(root);
  cleanups.push(() => {
    app.unmount();
    root.remove();
  });
  return { root, state };
}

/** 等待组件、异步数据源和 Ant Design 控件完成一次更新。 */
async function settle() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

/** 经实际 textarea 输入，验证失败和权限变化不会丢草稿。 */
async function input(root: HTMLElement, value: string) {
  const textarea = root.querySelector("textarea")!;
  textarea.value = value;
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
}

/** 从可见按钮名称点击，保持测试与模板结构解耦。 */
function click(root: HTMLElement, label: string) {
  const button = Array.from(root.querySelectorAll("button")).find(
    (item) => item.textContent?.replace(/\s/g, "") === label,
  );
  expect(button, label).toBeTruthy();
  button!.click();
}

beforeEach(() => {
  vi.spyOn(message, "error").mockImplementation(() => undefined as never);
  vi.spyOn(message, "success").mockImplementation(() => undefined as never);
  vi.spyOn(message, "warning").mockImplementation(() => undefined as never);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  cleanups.splice(0).forEach((dispose) => dispose());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("公共表单不自带保存按钮，只读详情不渲染调用方保存操作", async () => {
  const save = vi.fn();
  const panel = mount(
    false,
    { session, dataSource: { save, list: vi.fn() } },
    false,
  );
  expect(panel.root.textContent).not.toContain("保存");
  const detail = mount(false, { record });
  await settle();
  expect(detail.root.querySelector("textarea")!.disabled).toBe(true);
  expect(detail.root.textContent).not.toContain("保存");
  expect(save).not.toHaveBeenCalled();
});

it("受控表单不注册全局收集，失败保留草稿，重复点击只写一次", async () => {
  let rejectSave: (error: Error) => void = () => {};
  const save = vi.fn<QualityDataSource["save"]>(
    () =>
      new Promise<QualitySessionRecord>((_resolve, reject) => {
        rejectSave = reject;
      }),
  );
  const collector = vi.fn(() => vi.fn());
  const saved = vi.fn();
  const panel = mount(false, {
    session,
    dataSource: { save, list: vi.fn() },
    registerCollector: collector,
    onSaved: saved,
  });
  expect(collector).not.toHaveBeenCalled();
  await input(panel.root, "  保留我的草稿  ");
  click(panel.root, "保存");
  click(panel.root, "保存");
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0]?.[1]).toEqual({
    content: "保留我的草稿",
    severity: "MUST_FIX",
  });
  rejectSave(new Error("模拟失败"));
  await settle();
  expect(panel.root.querySelector("textarea")!.value).toBe("  保留我的草稿  ");
  expect(panel.root.textContent).not.toContain("模拟失败");
  expect(message.error).toHaveBeenCalledWith("模拟失败");
  expect(saved).not.toHaveBeenCalled();
});

it("会话切换拒绝旧保存回执，权限变化保留草稿并禁用保存", async () => {
  let finish: (value: QualitySessionRecord) => void = () => {};
  const save = vi.fn(
    () =>
      new Promise<QualitySessionRecord>((resolve) => {
        finish = resolve;
      }),
  );
  const saved = vi.fn();
  const panel = mount(false, {
    session,
    dataSource: { save, list: vi.fn() },
    onSaved: saved,
  });
  await input(panel.root, "旧会话");
  click(panel.root, "保存");
  panel.state.session = { ...session, sessionId: "s2" };
  await settle();
  await input(panel.root, "新会话草稿");
  finish(record);
  await settle();
  expect(saved).not.toHaveBeenCalled();
  panel.state.session = { ...session, sessionId: "s2", canCreate: false };
  await settle();
  expect(panel.root.querySelector("textarea")!.value).toBe("新会话草稿");
  expect(panel.root.querySelector("textarea")!.disabled).toBe(true);
});

it("未提供受控会话仍注册旧 collector，历史 items/select 契约不变", async () => {
  const unregister = vi.fn();
  const collector = vi.fn(() => unregister);
  mount(false, { registerCollector: collector });
  expect(collector).toHaveBeenCalledWith(
    "quality-submit",
    expect.any(Function),
  );
  const select = vi.fn();
  const history = mount(true, {
    items: [
      {
        record,
        targetDisplay: "对象 A",
        createdAtDisplay: "时间",
        severityDisplay: "必须修改",
        severityColor: "red",
        objectDeleted: false,
      },
    ],
    onSelect: select,
  });
  await settle();
  history.root
    .querySelector<HTMLButtonElement>(`[aria-label="${i18n.global.t("scenarioQuality.viewHistory")}"]`)!
    .click();
  expect(select).toHaveBeenCalledWith(
    expect.objectContaining({ qcId: record.qcId }),
  );
});

it("历史分页使用数据源总数，详情始终可读，定位由回调返回状态", async () => {
  const list = vi
    .fn<QualityDataSource["list"]>()
    .mockResolvedValue({ records: [record], total: 21 });
  const locate = vi.fn().mockResolvedValue({
    sessionId: "s1",
    requestId: "r1",
    status: "unavailable",
  });
  const panel = mount(true, {
    session,
    dataSource: { save: vi.fn(), list },
    locate,
  });
  await settle();
  expect(list).toHaveBeenCalledWith(
    expect.objectContaining({ sessionId: "s1" }),
    1,
    10,
  );
  panel.root
    .querySelector<HTMLButtonElement>(`[aria-label="${i18n.global.t("scenarioQuality.viewHistory")}"]`)!
    .click();
  await settle();
  expect(panel.root.querySelector("textarea")!.disabled).toBe(true);
  click(panel.root, "定位对象");
  await settle();
  expect(locate).toHaveBeenCalledWith(
    expect.objectContaining({ qcId: record.qcId }),
  );
  expect(message.warning).toHaveBeenCalledWith("当前无法定位该对象");
  expect(panel.root.textContent).not.toContain("当前无法定位该对象");
  click(panel.root, "返回历史");
  await settle();
  const next = panel.root.querySelector<HTMLElement>('[title="2"]');
  expect(next).toBeTruthy();
  next!.click();
  await settle();
  expect(list).toHaveBeenLastCalledWith(
    expect.objectContaining({ sessionId: "s1" }),
    2,
    10,
  );
});

it("定位成功使用一次性成功消息，不在详情内容区追加状态条", async () => {
  const list = vi
    .fn<QualityDataSource["list"]>()
    .mockResolvedValue({ records: [record], total: 1 });
  const locate = vi.fn().mockResolvedValue({
    sessionId: "s1",
    requestId: "r-success",
    status: "success",
  });
  const panel = mount(true, {
    session,
    dataSource: { save: vi.fn(), list },
    locate,
  });
  await settle();
  panel.root
    .querySelector<HTMLButtonElement>(`[aria-label="${i18n.global.t("scenarioQuality.viewHistory")}"]`)!
    .click();
  await settle();
  click(panel.root, "定位对象");
  await settle();
  expect(message.success).toHaveBeenCalledWith("已定位对象");
  expect(panel.root.textContent).not.toContain("已定位对象");
});

it("历史刷新失败可重试，切换会话不接受迟到列表", async () => {
  let finish: (value: {
    records: QualitySessionRecord[];
    total: number;
  }) => void = () => {};
  const list = vi
    .fn<QualityDataSource["list"]>()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockRejectedValueOnce(new Error("模拟查询失败"))
    .mockResolvedValue({ records: [], total: 0 });
  const panel = mount(true, { session, dataSource: { save: vi.fn(), list } });
  panel.state.session = { ...session, sessionId: "s2", taskId: "other" };
  await settle();
  finish({ records: [record], total: 1 });
  await settle();
  expect(panel.root.textContent).not.toContain(record.content);
  expect(panel.root.textContent).not.toContain("模拟查询失败");
  expect(panel.root.textContent).not.toContain(i18n.global.t("scenarioQuality.noHistory"));
  expect(message.error).toHaveBeenCalledWith("模拟查询失败");
  click(panel.root, "刷新");
  await settle();
  expect(panel.root.textContent).toContain(i18n.global.t("scenarioQuality.noHistory"));
});

it("正文校验阻止空写入，合法意见成功回传原记录且不重复保存", async () => {
  const save = vi.fn<QualityDataSource["save"]>().mockResolvedValue(record);
  const saved = vi.fn();
  const panel = mount(false, {
    session,
    dataSource: { save, list: vi.fn() },
    onSaved: saved,
  });
  click(panel.root, "保存");
  await settle();
  expect(save).not.toHaveBeenCalled();
  expect(message.error).toHaveBeenCalledWith("请输入质检意见");
  await input(panel.root, "有效意见");
  click(panel.root, "保存");
  await settle();
  expect(saved).toHaveBeenCalledOnce();
  expect(saved).toHaveBeenCalledWith(record);
  click(panel.root, "保存");
  await settle();
  expect(save).toHaveBeenCalledOnce();
});

it("同一会话恢复权限后使用当前权限提交，并保留打开时冻结目标", async () => {
  const save = vi.fn<QualityDataSource["save"]>().mockResolvedValue(record);
  const panel = mount(false, {
    session: { ...session, canCreate: false },
    dataSource: { save, list: vi.fn() },
  });
  // 权限同步不重新建会话，也不能把旧窗口目标换成当前新选对象。
  panel.state.session = {
    ...session,
    canCreate: true,
    target: { ...record.target, objectId: "runtime-b" },
  };
  await settle();
  await input(panel.root, "恢复权限后提交");
  click(panel.root, "保存");
  await settle();
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ canCreate: true, target: session.target }),
    { content: "恢复权限后提交", severity: "MUST_FIX" },
  );
});

it("只读历史允许定位，返回列表后迟到定位不污染另一条已删除对象详情", async () => {
  let finish: (result: {
    sessionId: string;
    requestId: string;
    status: "success";
  }) => void = () => {};
  const locate = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const deleted = {
    ...record,
    qcId: "deleted",
    content: "对象已删除仍可查看",
    objectExists: false,
  };
  const list = vi
    .fn<QualityDataSource["list"]>()
    .mockResolvedValue({ records: [record, deleted], total: 2 });
  const panel = mount(true, {
    session: { ...session, canCreate: false },
    dataSource: { save: vi.fn(), list },
    locate,
  });
  await settle();
  panel.root
    .querySelector<HTMLButtonElement>(`[aria-label="${i18n.global.t("scenarioQuality.viewHistory")}"]`)!
    .click();
  await settle();
  click(panel.root, "定位对象");
  expect(locate).toHaveBeenCalledOnce();
  click(panel.root, "返回历史");
  await settle();
  panel.root
    .querySelectorAll<HTMLButtonElement>(`[aria-label="${i18n.global.t("scenarioQuality.viewHistory")}"]`)[1]!
    .click();
  await settle();
  finish({ sessionId: "s1", requestId: "r1", status: "success" });
  await settle();
  expect(panel.root.querySelector("textarea")!.value).toBe(deleted.content);
  expect(panel.root.textContent).not.toContain("定位对象");
  expect(panel.root.textContent).not.toContain("已定位对象");
});
