import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, expect, it, vi } from "vitest";
import QcHistory from "./QcHistory.vue";
import type { ScenarioRegisterMessageHandler } from "../../type";

const api = vi.hoisted(() => ({ getQualityRecords: vi.fn() }));
const route = reactive({
  params: { taskId: "1", itemId: "first" },
  query: { layoutId: "qc" },
});
vi.mock("vue-router", () => ({ useRoute: () => route }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/views/scenario-iframe/api", () => ({ scenarioIframeApi: api }));
vi.mock("../common/QcHistory.vue", () => ({
  default: (props: Record<string, unknown>) => h("div", JSON.stringify(props)),
}));

/** 构造不同样本的审核结果，用于检查迟到响应是否串入当前面板。 */
function records(reviewerName: string) {
  return {
    current: { reviewerName, editable: true, issues: [] },
    history: { list: [], total: 0, pageNo: 1, pageSize: 100 },
  };
}

/** 等待异步查询和 Vue 更新完成。 */
async function settle() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

let cleanup: (() => void) | undefined;

/** 使用真实布局挂载测试，并保留销毁入口。 */
function mount(props: Record<string, unknown>) {
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp(QcHistory, props);
  app.mount(root);
  cleanup = () => {
    app.unmount();
    root.remove();
  };
  return root;
}

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.clearAllMocks();
});

it("切换样本后忽略旧查询并请求当前目标索引", async () => {
  let resolveFirst: (value: ReturnType<typeof records>) => void = () => {};
  api.getQualityRecords
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    )
    .mockResolvedValueOnce(records("新样本"));
  const requestTargets = vi.fn();
  const root = mount({ onTargetsRequest: requestTargets });
  route.params.itemId = "second";
  await settle();
  expect(root.textContent).toContain("新样本");
  resolveFirst(records("旧样本"));
  await settle();
  expect(root.textContent).toContain("新样本");
  expect(root.textContent).not.toContain("旧样本");
  expect(requestTargets).toHaveBeenCalledTimes(2);
  expect(api.getQualityRecords).toHaveBeenLastCalledWith(
    "1",
    expect.objectContaining({ itemId: "second" }),
  );
});

it("只响应宿主的历史刷新消息", async () => {
  route.params.itemId = "first";
  api.getQualityRecords.mockResolvedValue(records("审核员"));
  let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
  mount({
    registerMessageHandler: (
      handler: Parameters<ScenarioRegisterMessageHandler>[0],
    ) => {
      receive = handler;
      return () => {};
    },
  });
  await settle();
  const message = {
    channel: "scenario-annotation",
    protocolVersion: "1.0",
    source: "scenario",
    target: "qc",
    type: "QUALITY_HISTORY_REFRESH",
  } as const;
  receive?.({ ...message, source: "other" });
  await settle();
  expect(api.getQualityRecords).toHaveBeenCalledTimes(1);
  receive?.(message);
  await settle();
  expect(api.getQualityRecords).toHaveBeenCalledTimes(2);
});
