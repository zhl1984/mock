import { createApp, h, nextTick, reactive } from "vue";
import Antd from "ant-design-vue";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import QcPanel from "./QcPanel.vue";
import QcHistoryPanel from "./QcHistoryPanel.vue";
import {
  parseQualityObjectTarget,
  readQualityTarget,
} from "../common/qualityContext";
import type {
  ScenarioCollectHandler,
  ScenarioRegisterMessageHandler,
} from "../../type";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../config";

const route = vi.hoisted(() => ({
  params: { itemId: "1" },
  query: {} as Record<string, string>,
}));
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRoute: () => route,
}));
const target = {
  scope: "OBJECT",
  objectId: "object-b",
  objectName: "对象 B",
  labelId: 1,
  labelName: "车辆",
  annotationIds: ["b1", "b2"],
};
const cleanups: Array<() => void> = [];

/** 经真实布局和控件编辑，收集器及订阅都以管理器公开契约接入。 */
function mount(history = false) {
  const collectors = new Map<string, ScenarioCollectHandler>();
  let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
  const unregister = vi.fn();
  const ready = vi.fn();
  const activate = vi.fn();
  const view = vi.fn();
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp({
    render: () =>
      h(history ? QcHistoryPanel : QcPanel, {
        registerCollector: (
          purpose: string,
          handler: ScenarioCollectHandler,
        ) => {
          collectors.set(purpose, handler);
          return () => collectors.delete(purpose);
        },
        registerMessageHandler: (
          handler: Parameters<ScenarioRegisterMessageHandler>[0],
        ) => {
          receive = handler;
          return unregister;
        },
        onQualityReady: ready,
        ...(history
          ? { onAnnotationActivate: activate, onQualityView: view }
          : {}),
      }),
  });
  app.use(Antd).use(i18n).mount(root);
  const dispose = () => {
    app.unmount();
    root.remove();
  };
  cleanups.push(dispose);
  return {
    root,
    collectors,
    ready,
    unregister,
    activate,
    view,
    switchForm(form: string) {
      receive?.({
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source: "scenario",
        target: history ? "qc-history" : "qc",
        type: "QC_FORM_SWITCH",
        payload: { form },
      });
    },
  };
}

/** 输入用户可见正文，等待受控模型更新。 */
async function input(root: HTMLElement, value: string) {
  const textarea = root.querySelector("textarea")!;
  textarea.value = value;
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
}

beforeEach(() => {
  route.query = reactive({ qcForm: "templates", mode: "quality" });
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

it("对象意见切换原 Demo 后保留正文性质目标，多标注只收集一条意见", async () => {
  route.query.qualityTarget = JSON.stringify(target);
  const panel = mount();
  expect(panel.ready).toHaveBeenCalledOnce();
  const collect = panel.collectors.get("quality-submit")!;
  expect(await collect({ purpose: "quality-submit" })).toMatchObject({
    status: false,
  });
  await input(panel.root, "  边界需要调整  ");
  panel.root
    .querySelector<HTMLInputElement>('input[value="SUGGESTION"]')!
    .click();
  await nextTick();
  panel.switchForm("demo");
  await nextTick();
  expect(panel.root.querySelector("textarea")!.value).toBe("  边界需要调整  ");
  expect(await collect({ purpose: "quality-submit" })).toEqual({
    status: true,
    message: "",
    data: { content: "边界需要调整", severity: "SUGGESTION", target },
  });
  panel.switchForm("templates");
  await nextTick();
  expect(panel.root.textContent).toContain("对象 B");
  expect(
    panel.root.querySelector<HTMLInputElement>('input[value="SUGGESTION"]')!
      .checked,
  ).toBe(true);
});

it("新样本目标无对象残留，千字边界和卸载清理有效", async () => {
  const panel = mount();
  const collect = panel.collectors.get("quality-submit")!;
  // 公共输入控件会主动限长；旧 UI 草稿切回公共版时仍必须经收集器校验。
  panel.switchForm("demo");
  await nextTick();
  await input(panel.root, "字".repeat(1001));
  panel.switchForm("templates");
  await nextTick();
  expect(await collect({ purpose: "quality-submit" })).toMatchObject({
    status: false,
    message: "质检意见不能超过 1000 字符",
  });
  await input(panel.root, "字".repeat(1000));
  expect(await collect({ purpose: "quality-submit" })).toMatchObject({
    status: true,
    data: { target: { scope: "SAMPLE", itemId: "1" } },
  });
  cleanups.pop()!();
  expect(panel.collectors.size).toBe(0);
  expect(panel.unregister).toHaveBeenCalledOnce();
});

it.each([
  "bad-json",
  "null",
  JSON.stringify({ ...target, objectId: "" }),
  JSON.stringify({ scope: "SAMPLE", itemId: "1" }),
])("无效对象上下文 %s 不降级为样本", async (value) => {
  route.query.qualityTarget = value;
  const panel = mount();
  expect(panel.root.querySelector("textarea")).toBeNull();
  expect(
    await panel.collectors.get("quality-submit")!({
      purpose: "quality-submit",
    }),
  ).toMatchObject({
    status: false,
    message: expect.stringContaining("目标未就绪"),
  });
});

it("查看历史及切换展示均不注册收集器，未知记录显示空态", async () => {
  route.query = reactive({
    qcForm: "templates",
    mode: "view",
    qcId: "demo-qc-2",
  });
  const panel = mount();
  expect(panel.collectors.size).toBe(0);
  expect(panel.root.querySelector("textarea")!.disabled).toBe(true);
  expect(panel.root.textContent).toContain("建议修改");
  panel.switchForm("demo");
  await nextTick();
  expect(panel.root.querySelector("textarea")!.value).toBe(
    "请检查样本整体完整性",
  );
  route.query.qcId = "missing";
  await nextTick();
  expect(panel.root.textContent).toContain("未找到质检消息");
  expect(panel.collectors.size).toBe(0);
});

it("公共历史对象只定位，样本及已删除对象使用现有查看出口", async () => {
  const panel = mount(true);
  const cards = panel.root.querySelectorAll<HTMLButtonElement>(
    'button[aria-label="查看质检记录"]',
  );
  cards[0]!.click();
  expect(panel.activate).toHaveBeenLastCalledWith({
    annotationId: "demo-annotation-1",
  });
  expect(panel.view).not.toHaveBeenCalled();
  cards[1]!.click();
  expect(panel.view).toHaveBeenLastCalledWith({
    qcId: "demo-qc-2",
    annotationId: "",
    qcForm: "templates",
  });
  cards[2]!.click();
  expect(panel.activate).toHaveBeenLastCalledWith({ annotationId: null });
  expect(panel.view).toHaveBeenLastCalledWith({
    qcId: "demo-qc-3",
    annotationId: "",
    qcForm: "templates",
  });
  panel.switchForm("demo");
  await nextTick();
  expect(
    panel.root.querySelectorAll('button[aria-label="查看质检记录"]'),
  ).toHaveLength(0);
});

it("目标解析复制关联数组并拒绝错误 ID，不修改来源快照", () => {
  const parsed = parseQualityObjectTarget(target)!;
  parsed.annotationIds.push("b3");
  expect(target.annotationIds).toEqual(["b1", "b2"]);
  expect(
    parseQualityObjectTarget({ ...target, annotationIds: [{}] }),
  ).toBeNull();
  expect(parseQualityObjectTarget({ ...target, objectId: NaN })).toBeNull();
  expect(readQualityTarget(undefined, "")).toBeNull();
});
