import { createApp, h, nextTick, type App, type SetupContext } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScenarioMessage } from "../../type";
import type {
  QualityDataSource,
  QualitySessionRecord,
} from "../common/qualitySession";

const shared = vi.hoisted(() => ({
  panel: {} as Record<string, unknown>,
  history: {} as Record<string, unknown>,
  layoutId: "pc-qc",
  save: vi.fn(),
  openDetail: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/views/scenario-iframe/api", () => ({ scenarioIframeApi: {} }));
vi.mock("@/stores/user", () => ({ useUserStore: () => ({ user: null }) }));
vi.mock("vue-router", () => ({
  useRoute: () => ({
    params: { taskId: "task", itemId: "item", layoutId: "pc-qc" },
    query: {
      qualityMock: "1",
      layoutId: shared.layoutId,
      taskMode: "QUALITY",
      itemMode: "1",
    },
  }),
}));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("../common/QualityPanel.vue", () => ({
  default: {
    setup(_props: unknown, { attrs, slots }: SetupContext) {
      return () => {
        shared.panel = { ...attrs, dataSource: attrs["data-source"] };
        return h(
          "div",
          slots.actions?.({ save: shared.save, saving: false, canSave: true }),
        );
      };
    },
  },
}));
vi.mock("../common/QcHistory.vue", () => ({
  default: {
    setup(_props: unknown, { attrs }: SetupContext) {
      return () => {
        shared.history = { ...attrs };
        return h("div", [
          h("button", { class: "sqh-record", onClick: shared.openDetail }, [
            h("span", "历史意见"),
          ]),
          h("button", { onClick: shared.refresh }, "刷新"),
        ]);
      };
    },
  },
}));
import QualityEntry from "./QualityEntry.vue";

const session = {
  sessionId: "session",
  taskId: "task",
  itemId: "item",
  itemName: "样本",
  qualityTaskId: "mock-q",
  dataSource: "mock" as const,
  canCreate: true,
  target: { scope: "SAMPLE" as const, itemId: "item" },
};
let app: App;
let root: HTMLDivElement;
let receive: (message: ScenarioMessage<string>) => void;
const ready = vi.fn();
const saved = vi.fn();
const validate = vi.fn();
const locate = vi.fn();
const unregister = vi.fn();

/** 通过公开消息入口与组件 props 验证协作，不读取 Vue 源码字符串。 */
function send(type: string, payload: unknown) {
  receive({
    channel: "scenario-annotation",
    protocolVersion: "1.0",
    source: "scenario",
    target: "qc",
    type,
    payload,
  });
}

/** 新增与历史测试复用挂载配置，props 独立声明，避免被识别为组件定义。 */
function mountEntry() {
  const props = {
    registerMessageHandler: (
      handler: (message: ScenarioMessage<string>) => void,
    ) => {
      receive = handler;
      return unregister;
    },
    "onQuality-ready": ready,
    "onQuality-saved": saved,
    "onQuality-validate": validate,
    "onQuality-locate": locate,
  };
  app = createApp(QualityEntry, props);
  app.component("AEmpty", () => null);
  app.component("AButton", {
    setup(_props: unknown, { attrs, slots }: SetupContext) {
      return () => h("button", attrs, slots.default?.());
    },
  });
  app.mount(root);
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  shared.panel = {};
  root = document.createElement("div");
  document.body.append(root);
  mountEntry();
});
afterEach(() => {
  app.unmount();
  root.remove();
  shared.layoutId = "pc-qc";
  vi.unstubAllGlobals();
});

describe("road 质检会话与宿主确认", () => {
  // 验证 HTTP 环境的请求编号生成、宿主回执关联及 Mock 写入都不依赖原生 UUID。
  it.each([undefined, {}])(
    "缺少原生 UUID 时仍完成保存前确认与评论保存：%s",
    async (crypto) => {
      vi.stubGlobal("crypto", crypto);
      send("QUALITY_SESSION_SYNC", session);
      await nextTick();
      const api = shared.panel.dataSource as QualityDataSource;
      const ids = new Set<string>();
      for (let index = 0; index < 2; index += 1) {
        const saving = api.save(session, {
          content: "意见",
          severity: "MUST_FIX",
        });
        await Promise.resolve();
        const request = validate.mock.calls[index]?.[0];
        expect(request).toMatchObject({
          sessionId: session.sessionId,
          requestId: expect.any(String),
        });
        ids.add(request.requestId);
        send("QUALITY_VALIDATE_RESULT", { ...request, status: "success" });
        await expect(saving).resolves.toMatchObject({
          content: "意见",
          qcId: expect.any(String),
        });
      }
      expect(ids.size).toBe(2);
    },
  );
  it("PC 历史卡片不进入详情，刷新按钮仍可操作", async () => {
    app.unmount();
    shared.layoutId = "pc-qc-history";
    mountEntry();
    send("QUALITY_SESSION_SYNC", { ...session, canCreate: false });
    await nextTick();
    root.querySelector("span")!.click();
    root.querySelector<HTMLButtonElement>(".sqh-record")!.click();
    expect(shared.openDetail).not.toHaveBeenCalled();
    root.querySelectorAll("button")[1]!.click();
    expect(shared.refresh).toHaveBeenCalledOnce();
  });

  it("road 绘制保存操作并调用公共插槽能力，不另建保存流程", async () => {
    send("QUALITY_SESSION_SYNC", session);
    await nextTick();
    const button = root.querySelector("button");
    expect(button?.textContent).toBe("scenarioIframeLayout.saveQualityComment");
    button!.click();
    expect(shared.save).toHaveBeenCalledOnce();
    expect(validate).not.toHaveBeenCalled();
  });
  it("历史只读权限回声不会取消正在进行的定位", async () => {
    app.unmount();
    shared.layoutId = "pc-qc-history";
    mountEntry();
    send("QUALITY_SESSION_SYNC", { ...session, canCreate: false });
    await nextTick();
    const record: QualitySessionRecord = {
      ...session,
      target: {
        scope: "OBJECT",
        objectId: "uuid",
        objectName: "对象",
        annotationIds: ["uuid"],
      },
      qcId: "mock-qc",
      content: "意见",
      severity: "MUST_FIX",
      reviewerName: "Mock",
      createdAt: "2026-10-27",
      annotationId: "uuid",
    };
    const locating = (
      shared.history.locate as (row: QualitySessionRecord) => Promise<unknown>
    )(record);
    send("QUALITY_SESSION_SYNC", { ...session, canCreate: false });
    const request = locate.mock.calls[0]?.[0];
    send("QUALITY_LOCATE_RESULT", {
      sessionId: session.sessionId,
      requestId: request.requestId,
      status: "success",
    });
    await expect(locating).resolves.toMatchObject({ status: "success" });
  });
  it("订阅后ready；拒绝跨任务消息，保存前确认，成功后只发一次通知", async () => {
    expect(ready).toHaveBeenCalledOnce();
    send("QUALITY_SESSION_SYNC", { ...session, itemId: "wrong" });
    await nextTick();
    expect(shared.panel.session).toBeUndefined();
    send("QUALITY_SESSION_SYNC", session);
    await nextTick();
    const api = shared.panel.dataSource as QualityDataSource;
    const promise = api.save(session, {
      content: "意见",
      severity: "MUST_FIX",
    });
    await Promise.resolve();
    const request = validate.mock.calls[0]?.[0];
    expect(request.sessionId).toBe(session.sessionId);
    send("QUALITY_VALIDATE_RESULT", { ...request, status: "success" });
    const record = await promise;
    (shared.panel.onSaved as (row: QualitySessionRecord) => void)(record);
    expect(saved).toHaveBeenCalledExactlyOnceWith({
      sessionId: session.sessionId,
      record,
    });
  });
  it("等待确认期间撤权拒绝写入", async () => {
    send("QUALITY_SESSION_SYNC", session);
    await nextTick();
    const promise = (shared.panel.dataSource as QualityDataSource).save(
      session,
      { content: "意见", severity: "MUST_FIX" },
    );
    const rejected = expect(promise).rejects.toThrow();
    await Promise.resolve();
    send("QUALITY_SESSION_SYNC", { ...session, canCreate: false });
    await rejected;
    expect(sessionStorage.length).toBe(0);
    expect((shared.panel.session as typeof session).target).toEqual(
      session.target,
    );
  });
});
