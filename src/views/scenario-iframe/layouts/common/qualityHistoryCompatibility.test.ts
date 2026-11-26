import { createApp, h, nextTick, type Component } from "vue";
import Antd from "ant-design-vue";
import { createPinia } from "pinia";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import QcHistory from "./QcHistory.vue";
import PropertyPanel from "./PropertyPanel.vue";
import type { QualityHistoryItem } from "../../templates/qualityComment";
import type { QualityDataSource, QualitySession } from "./qualitySession";

const route = vi.hoisted(() => ({
  query: {
    mode: "quality",
    taskMode: "QUALITY" as string | undefined,
    itemMode: "1",
  },
  params: { scenarioType: "", taskId: "1", itemId: "2" },
}));
const getTaskInfo = vi.hoisted(() => vi.fn());
const saveQualityIssue = vi.hoisted(() => vi.fn());
vi.mock("@/views/scenario-iframe/api", async (original) => {
  const api = await original<typeof import("@/views/scenario-iframe/api")>();
  return {
    ...api,
    scenarioIframeApi: {
      ...api.scenarioIframeApi,
      getTaskInfo,
      saveQualityIssue,
    },
  };
});
vi.mock("vue-router", async (original) => ({
  ...(await original<typeof import("vue-router")>()),
  useRoute: () => route,
}));
// 使用真实历史模板验证上游分组展示，不把异步分包加载时机纳入断言。
vi.mock("../../templates", async () => ({
  SCENARIO_TEMPLATE_COMPONENTS: {
    "qc-history": (await import("../../templates/QcHistory.vue")).default,
    qc: (await import("../../templates/QcForm.vue")).default,
    property: (await import("../../templates/PropertyForm.vue")).default,
  },
}));
const cleanups: Array<() => void> = [];
const session: QualitySession = {
  sessionId: "history-session",
  taskId: "task",
  itemId: "item",
  itemName: "样本",
  qualityTaskId: "quality-task",
  dataSource: "mock",
  canCreate: false,
  target: null,
};

/** 以真实组件和控件检查调用方可观察的事件与展示。 */
function mount(
  props: Record<string, unknown>,
  component: Component = QcHistory,
) {
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp({ render: () => h(component, props) });
  app.use(Antd).use(createPinia()).use(i18n).mount(root);
  cleanups.push(() => {
    app.unmount();
    root.remove();
  });
  return root;
}

/** 等待查询 Promise 与 Vue 更新完成。 */
async function settle() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

/** 根据可访问名称定位操作，避免绑定内部 class。 */
function namedButton(root: HTMLElement, label: string) {
  return Array.from(root.querySelectorAll("button")).find(
    (button) =>
      button.getAttribute("aria-label") === label ||
      button.textContent?.replace(/\s/g, "") === label,
  );
}

beforeEach(() => {
  route.query.taskMode = "QUALITY";
  route.query.itemMode = "1";
  route.params.scenarioType = "";
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.unstubAllGlobals();
});

it("旧 items 模式保留上游样本批注入口", async () => {
  route.params.scenarioType = "2d";
  route.query.taskMode = undefined;
  const sampleComment = vi.fn();
  const root = mount({
    showSampleComment: true,
    onSampleComment: sampleComment,
  });
  await settle();
  namedButton(root, "样本批注")!.click();
  expect(sampleComment).toHaveBeenCalledOnce();
});

it.each([
  { scenarioType: "2d", itemStatus: "UNREVIEWED", closesOnSave: false },
  { scenarioType: "2d", itemStatus: "REWORK_REVIEW", closesOnSave: false },
  { scenarioType: "2d", itemStatus: "REVIEWED", closesOnSave: false },
  { scenarioType: "health", itemStatus: "UNREVIEWED", closesOnSave: true },
])(
  "$scenarioType 质检样本 $itemStatus 保存批注后遵循各自的面板行为",
  async ({ scenarioType, itemStatus, closesOnSave }) => {
    route.params.scenarioType = scenarioType;
    route.query.itemMode = scenarioType === "2d" ? "0" : "1";
    getTaskInfo.mockClear().mockResolvedValue({
      samples: [{ itemId: 2, itemName: "样本", itemStatus, editable: false }],
    });
    saveQualityIssue.mockClear().mockResolvedValue(21);
    const sampleComment = vi.fn();
    const closePropertyPanel = vi.fn();
    const history = mount({
      showSampleComment: true,
      onSampleComment: sampleComment,
    });
    const property = mount(
      {
        initialSnapshot: {
          objectId: "car",
          schema: [],
          values: {},
          qualityTarget: {
            scope: "OBJECT",
            objectId: "car",
            objectName: "车",
            annotationIds: [1],
            annotationObjectId: 1,
          },
        },
        onClose: closePropertyPanel,
      },
      PropertyPanel,
    );
    await settle();

    const sampleButton = namedButton(history, "样本批注");
    expect(sampleButton?.disabled).toBe(false);
    sampleButton?.click();
    expect(sampleComment).toHaveBeenCalledOnce();
    const textarea = property.querySelector("textarea");
    expect(textarea?.disabled).toBe(false);
    expect(getTaskInfo).not.toHaveBeenCalled();
    textarea!.value = "请核对对象";
    textarea!.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const save = namedButton(property, "保存");
    expect(save?.disabled).toBe(false);
    save?.click();
    await settle();
    expect(saveQualityIssue).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({
        itemId: 2,
        annotationObjectId: 1,
        description: "请核对对象",
      }),
    );
    expect(closePropertyPanel).toHaveBeenCalledTimes(closesOnSave ? 1 : 0);
    if (!closesOnSave) expect(textarea?.value).toBe("");
  },
);

const currentSampleIssue = {
  id: 6101,
  scope: "SAMPLE" as const,
  trackId: null,
  annotationObjectId: null,
  description: "请核对样本",
  severity: "MUST_FIX" as const,
  severityDisplay: "必须修改",
  severityColor: "red",
  deleted: false,
  targetDisplay: "样本",
};

it("正在审核的样本批注打开弹窗时带上已有正文", async () => {
  const sampleComment = vi.fn();
  const root = mount({
    showSampleComment: true,
    reviewEnabled: true,
    reviewCurrent: {
      reviewerName: "张三",
      editable: true,
      issues: [currentSampleIssue],
    },
    reviewGroups: [],
    onSampleComment: sampleComment,
  });
  await settle();
  namedButton(root, "样本批注")!.click();
  expect(sampleComment).toHaveBeenCalledWith({
    id: 6101,
    editable: true,
    description: "请核对样本",
    issueLevel: "MUST_FIX",
  });
});

it("2D 正在审核不可编辑时仍保留入口并传递只读批注", async () => {
  route.params.scenarioType = "2d";
  route.query.itemMode = "0";
  const sampleComment = vi.fn();
  const root = mount({
    showSampleComment: true,
    reviewEnabled: true,
    reviewCurrent: {
      reviewerName: "张三",
      editable: false,
      issues: [currentSampleIssue],
    },
    reviewGroups: [],
    onSampleComment: sampleComment,
  });
  await settle();
  namedButton(root, i18n.global.t("scenarioQuality.viewHistory"))!.click();
  expect(namedButton(root, "样本批注")).toBeDefined();
  expect(sampleComment).toHaveBeenCalledWith({
    id: 6101,
    description: "请核对样本",
    issueLevel: "MUST_FIX",
    editable: false,
  });
});

it("历史搜索按内容过滤并展示无命中空状态", async () => {
  const items: QualityHistoryItem[] = ["审核意见甲", "审核意见乙"].map(
    (content, index) => ({
      record: {
        qcId: `record-${index}`,
        content,
        severity: "MUST_FIX",
        createdAt: `2026-10-28T0${index}:00:00Z`,
        reviewerName: `审核员${index}`,
        target: { scope: "SAMPLE", itemId: "item" },
        annotationId: "",
      },
      createdAtDisplay: content,
      targetDisplay: "样本",
      severityDisplay: "必须修改",
      severityColor: "red",
      objectDeleted: false,
      groupKey: `审核员${index}`,
    }),
  );
  const root = mount({ items });
  await settle();
  const input = root.querySelector<HTMLInputElement>(".qch-search input")!;
  input.value = "意见乙";
  input.dispatchEvent(new Event("input"));
  await settle();
  expect(root.textContent).toContain("审核意见乙");
  expect(root.textContent).not.toContain("审核意见甲");
  input.value = "不存在";
  input.dispatchEvent(new Event("input"));
  await settle();
  expect(root.textContent).toContain(
    i18n.global.t("scenarioIframeLayout.noSearchResults"),
  );
});

it("样本批注默认关闭且查看模式不开放新增入口", async () => {
  const defaultRoot = mount({});
  await settle();
  expect(namedButton(defaultRoot, "样本批注")).toBeUndefined();
  route.query.taskMode = "READONLY";
  const viewRoot = mount({ showSampleComment: true });
  await settle();
  expect(namedButton(viewRoot, "样本批注")).toBeUndefined();
});

it("上游按审核人分组后每条意见仍展示自己的时间并发出原记录", async () => {
  const items: QualityHistoryItem[] = ["上午", "下午"].map((time, index) => ({
    record: {
      qcId: `record-${index}`,
      content: `意见 ${index}`,
      severity: "MUST_FIX",
      createdAt: `2026-10-28T0${index}:00:00Z`,
      reviewerName: "审核员甲",
      target: { scope: "SAMPLE", itemId: "item" },
      annotationId: "",
    },
    createdAtDisplay: time,
    targetDisplay: "样本",
    severityDisplay: "必须修改",
    severityColor: "red",
    objectDeleted: false,
    groupKey: "审核员甲",
  }));
  const select = vi.fn();
  const root = mount({ items, groupByReview: true, onSelect: select });
  await settle();
  expect(root.querySelectorAll("article")).toHaveLength(1);
  const records = root.querySelectorAll<HTMLButtonElement>(
    `[aria-label="${i18n.global.t("scenarioQuality.viewHistory")}"]`,
  );
  expect(records).toHaveLength(2);
  expect(records[0]!.textContent).toContain("上午");
  expect(records[1]!.textContent).toContain("下午");
  records[1]!.click();
  expect(select).toHaveBeenCalledWith(items[1]!.record);
});

it("受控历史刷新回到第一页且不再通知外部重复查询", async () => {
  const list = vi.fn<QualityDataSource["list"]>().mockResolvedValue({
    records: [],
    total: 21,
  });
  const refresh = vi.fn();
  const root = mount({
    session,
    dataSource: { list, save: vi.fn() },
    onRefresh: refresh,
  });
  await settle();
  root.querySelector<HTMLElement>('[title="2"]')!.click();
  await settle();
  expect(list).toHaveBeenLastCalledWith(session, 2, 10);
  // 宿主工具栏不再由面板渲染，改用面板自带的刷新按钮触发同一刷新逻辑。
  namedButton(root, "刷新")!.click();
  await settle();
  expect(list).toHaveBeenCalledTimes(3);
  expect(list).toHaveBeenLastCalledWith(session, 1, 10);
  expect(refresh).not.toHaveBeenCalled();
});
