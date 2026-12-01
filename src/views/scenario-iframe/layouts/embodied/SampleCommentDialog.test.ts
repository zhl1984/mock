import { createApp, h, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import SampleCommentDialog from "../common/SampleCommentDialog.vue";
import type { ScenarioRegisterMessageHandler } from "../../type";

const route = vi.hoisted(() => ({
  params: { scenarioType: "embodied", taskId: "2001", itemId: "301" },
}));
const api = vi.hoisted(() => ({
  getTaskInfo: vi.fn(),
  updateQualityIssue: vi.fn(),
  saveQualityIssue: vi.fn(),
}));
vi.mock("vue-router", () => ({ useRoute: () => route }));
vi.mock("@/views/scenario-iframe/api", () => ({ scenarioIframeApi: api }));

let cleanup: (() => void) | undefined;

/** 挂载具身弹窗，由测试模拟宿主发送消息。 */
function mount(handler: ScenarioRegisterMessageHandler) {
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp({
    render: () => h(SampleCommentDialog, { registerMessageHandler: handler }),
  });
  app.use(Antd).use(i18n).mount(root);
  cleanup = () => {
    app.unmount();
    root.remove();
  };
}

/** 等待弹窗和响应式更新完成。 */
async function settle() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

/** 填写正文并触发表单保存。 */
async function save(content: string) {
  const input = document.body.querySelector("textarea")!;
  input.value = content;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await settle();
  Array.from(document.body.querySelectorAll("button"))
    .find(
      (button) =>
        button.textContent?.replace(/\s/g, "") ===
        i18n.global.t("scenarioIframeLayout.saveQualityComment"),
    )!
    .click();
  await settle();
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
  cleanup?.();
  cleanup = undefined;
  vi.unstubAllGlobals();
});

it("回填具身样本问题并按原 ID 更新", async () => {
  api.updateQualityIssue.mockResolvedValue(undefined);
  let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
  mount((handler) => {
    receive = handler;
    return () => {};
  });
  receive?.({
    type: "SAMPLE_COMMENT_REFRESH",
    payload: { id: 6101, description: "旧批注", issueLevel: "SUGGESTION" },
  } as Parameters<NonNullable<typeof receive>>[0]);
  await settle();
  expect(document.body.querySelector("textarea")?.value).toBe("旧批注");
  await save("新批注");
  expect(api.updateQualityIssue).toHaveBeenCalledWith("2001", 6101, {
    description: "新批注",
    issueLevel: "SUGGESTION",
  });
  expect(api.saveQualityIssue).not.toHaveBeenCalled();
});

it("空草稿清除旧问题并新增样本批注", async () => {
  api.getTaskInfo.mockResolvedValue({
    samples: [{ itemId: 301, itemName: "样本" }],
  });
  api.saveQualityIssue.mockResolvedValue(6201);
  let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
  mount((handler) => {
    receive = handler;
    return () => {};
  });
  receive?.({
    type: "SAMPLE_COMMENT_REFRESH",
    payload: { id: 6101, description: "旧批注", issueLevel: "SUGGESTION" },
  } as Parameters<NonNullable<typeof receive>>[0]);
  receive?.({ type: "SAMPLE_COMMENT_REFRESH", payload: {} } as Parameters<
    NonNullable<typeof receive>
  >[0]);
  await settle();
  expect(document.body.querySelector("textarea")?.value).toBe("");
  await save("新增批注");
  expect(api.saveQualityIssue).toHaveBeenCalledWith("2001", {
    itemId: 301,
    itemName: "样本",
    description: "新增批注",
    issueLevel: "MUST_FIX",
  });
  expect(api.updateQualityIssue).not.toHaveBeenCalled();
});
