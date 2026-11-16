import { createApp, h, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import SampleCommentDialog from "./SampleCommentDialog.vue";
import QcHistory from "./QcHistory.vue";
vi.mock("../../templates", async () => ({
  SCENARIO_TEMPLATE_COMPONENTS: {
    "qc-history": (await import("../../templates/QcHistory.vue")).default,
    qc: (await import("../../templates/QcForm.vue")).default,
  },
}));
import type { ScenarioRegisterMessageHandler } from "../../type";

const route = vi.hoisted(() => ({
  params: { scenarioType: "health", taskId: "2001", itemId: "301" },
  query: { mode: "quality", layoutId: "sample-comment" },
}));
const api = vi.hoisted(() => ({
  getQualityRecords: vi.fn(),
  getTaskInfo: vi.fn(),
  updateQualityIssue: vi.fn(),
  saveQualityIssue: vi.fn(),
}));
vi.mock("vue-router", () => ({ useRoute: () => route }));
vi.mock("@/views/scenario-iframe/api", () => ({ scenarioIframeApi: api }));

const cleanups: Array<() => void> = [];

/** 挂上真实弹窗，消息处理器由测试代为投递。 */
function mount(handler: ScenarioRegisterMessageHandler) {
  return mountContent(() =>
    h(SampleCommentDialog, { registerMessageHandler: handler }),
  );
}

/** 挂载测试用页面并统一释放组件。 */
function mountContent(render: () => ReturnType<typeof h>) {
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp({ render });
  app.use(Antd).use(i18n).mount(root);
  cleanups.push(() => {
    app.unmount();
    root.remove();
  });
  return root;
}

/** 等查询和弹窗传送完成。 */
async function settle() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

function textarea() {
  return document.body.querySelector("textarea");
}

beforeEach(() => {
  vi.clearAllMocks();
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

const draft = {
  id: 6101,
  description: "正在审核中的样本批注",
  issueLevel: "SUGGESTION",
  editable: true,
};

it.each([true, false])(
  "挂载前后收到批注都直接回填且不查询，early=%s",
  async (early) => {
    let receive:
      | ((message: { type: string; payload?: unknown }) => void)
      | undefined;
    mount((handler) => {
      receive = handler;
      return () => {};
    });
    if (!early) await settle();
    receive?.({ type: "SAMPLE_COMMENT_REFRESH", payload: draft });
    await settle();
    expect(textarea()?.value).toBe(draft.description);
    expect(
      document.body.querySelector<HTMLInputElement>('input[value="SUGGESTION"]')
        ?.checked,
    ).toBe(true);
    expect(api.getQualityRecords).not.toHaveBeenCalled();
  },
);

it("复用弹窗打开无批注样本时清掉旧内容", async () => {
  let receive:
    | ((message: { type: string; payload?: unknown }) => void)
    | undefined;
  mount((handler) => {
    receive = handler;
    return () => {};
  });
  receive?.({ type: "SAMPLE_COMMENT_REFRESH", payload: draft });
  await settle();
  receive?.({ type: "SAMPLE_COMMENT_REFRESH", payload: {} });
  await settle();
  expect(textarea()?.value).toBe("");
  expect(api.getQualityRecords).not.toHaveBeenCalled();
});

it("保存已回填批注使用原问题 ID 更新", async () => {
  api.getTaskInfo.mockResolvedValue({
    samples: [{ itemId: 301, itemName: "样本" }],
  });
  api.updateQualityIssue.mockResolvedValue(undefined);
  let receive:
    | ((message: { type: string; payload?: unknown }) => void)
    | undefined;
  mount((handler) => {
    receive = handler;
    return () => {};
  });
  receive?.({
    type: "SAMPLE_COMMENT_REFRESH",
    payload: { ...draft, editable: false },
  });
  await settle();
  expect(textarea()?.disabled).toBe(false);
  textarea()!.value = "修改后的批注";
  textarea()!.dispatchEvent(new Event("input", { bubbles: true }));
  await settle();
  Array.from(document.body.querySelectorAll("button"))
    .find(
      (button) =>
        button.textContent?.replace(/\s/g, "") ===
        i18n.global.t("scenarioIframeLayout.saveQualityComment"),
    )!
    .click();
  await settle();
  expect(api.updateQualityIssue).toHaveBeenCalledWith("2001", 6101, {
    description: "修改后的批注",
    issueLevel: draft.issueLevel,
  });
  expect(api.saveQualityIssue).not.toHaveBeenCalled();
  expect(api.getTaskInfo).not.toHaveBeenCalled();
  expect(api.getQualityRecords).not.toHaveBeenCalled();
});

it.each([true, false])(
  "点击正在审核的实际样本行后弹窗显示原文，editable=%s",
  async (editable) => {
    let receive:
      | ((message: { type: string; payload?: unknown }) => void)
      | undefined;
    const root = mountContent(() =>
      h("div", [
        h(SampleCommentDialog, {
          registerMessageHandler: (
            handler: Parameters<ScenarioRegisterMessageHandler>[0],
          ) => {
            receive = handler;
            return () => {};
          },
        }),
        h(QcHistory, {
          reviewEnabled: true,
          reviewCurrent: {
            reviewerName: "审核员",
            editable,
            issues: [
              {
                id: 6101,
                scope: "SAMPLE",
                description: draft.description,
                severity: "SUGGESTION",
                severityDisplay: "建议修改",
                severityColor: "gold",
                deleted: false,
                trackId: null,
                annotationObjectId: null,
                targetDisplay: "样本",
              },
            ],
          },
          reviewGroups: [],
          // 模拟宿主把 OPEN 的载荷原样作为 REFRESH 送入已就绪弹窗。
          onSampleComment: (payload: unknown) =>
            receive?.({ type: "SAMPLE_COMMENT_REFRESH", payload }),
        }),
      ]),
    );
    await settle();
    const row = Array.from(root.querySelectorAll("button")).find(
      (button) => button.textContent?.replace(/\s/g, "") === draft.description,
    )!;
    row.click();
    await settle();
    expect(textarea()?.value).toBe(draft.description);
    expect(textarea()?.disabled).toBe(false);
    expect(api.getQualityRecords).not.toHaveBeenCalled();
  },
);

it("无样本批注时保存调用新增接口", async () => {
  api.getTaskInfo.mockResolvedValue({
    samples: [{ itemId: 301, itemName: "样本" }],
  });
  api.saveQualityIssue.mockResolvedValue(6201);
  let receive:
    | ((message: { type: string; payload?: unknown }) => void)
    | undefined;
  mount((handler) => {
    receive = handler;
    return () => {};
  });
  receive?.({ type: "SAMPLE_COMMENT_REFRESH", payload: {} });
  await settle();
  textarea()!.value = "新增批注";
  textarea()!.dispatchEvent(new Event("input", { bubbles: true }));
  await settle();
  Array.from(document.body.querySelectorAll("button"))
    .find(
      (button) =>
        button.textContent?.replace(/\s/g, "") ===
        i18n.global.t("scenarioIframeLayout.saveQualityComment"),
    )!
    .click();
  await settle();
  expect(api.saveQualityIssue).toHaveBeenCalledWith("2001", {
    itemId: 301,
    itemName: "样本",
    description: "新增批注",
    issueLevel: "MUST_FIX",
  });
  expect(api.updateQualityIssue).not.toHaveBeenCalled();
  expect(api.getQualityRecords).not.toHaveBeenCalled();
});
