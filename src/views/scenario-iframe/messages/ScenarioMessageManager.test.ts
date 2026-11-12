import {
  createApp,
  defineComponent,
  h,
  nextTick,
  reactive,
  toHandlers,
} from "vue";
import { describe, expect, it, vi } from "vitest";
import ScenarioMessageManager from "./ScenarioMessageManager.vue";
import type {
  ScenarioAnnotationsSyncPayload,
  ScenarioRegisterMessageHandler,
} from "../type";
import { SCENARIO_MESSAGE_CHANNEL, SCENARIO_PROTOCOL_VERSION } from "../config";
import type { PlatformMessageClientOptions } from "./platform";
import { createMemoryHistory, createRouter } from "vue-router";

const client = vi.hoisted(() => ({
  post: vi.fn(),
  request: vi.fn().mockResolvedValue({ time: 1.123 }),
  destroy: vi.fn(),
  log: undefined as boolean | undefined,
  receiveMessage: undefined as PlatformMessageClientOptions["onMessage"],
}));
vi.mock("./platform", () => ({
  PlatformMessageClient: class {
    /** 保留入站回调以验证消息载荷被完整传给布局。 */
    constructor(options: PlatformMessageClientOptions) {
      client.receiveMessage = options.onMessage;
      client.log = options.log;
    }
    post = client.post;
    request = client.request;
    destroy = client.destroy;
  },
}));
vi.mock("@/stores/theme", () => ({
  useThemeStore: () => ({ setRuntimeThemeMode: vi.fn() }),
}));
vi.mock("@/locales", () => ({ setLocale: vi.fn() }));

/** 使用真实路由 query 验证字符串解析，防止 false 或重复参数被误开启。 */
describe("ScenarioMessageManager logging", () => {
  it.each([
    { query: "", enabled: false },
    { query: "?log=true", enabled: true },
    { query: "?log=false", enabled: false },
    { query: "?log=1", enabled: false },
    { query: "?log=true&log=false", enabled: false },
  ])("query $query 对应日志 $enabled", async ({ query, enabled }) => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/scenario", component: ScenarioMessageManager }],
    });
    await router.push(`/scenario${query}`);
    const app = createApp(() =>
      h(ScenarioMessageManager, { platformType: "label" }),
    );
    app.use(router);
    app.mount(document.createElement("div"));
    try {
      expect(client.log).toBe(enabled);
    } finally {
      app.unmount();
    }
  });
});

describe("ScenarioMessageManager slot bindings", () => {
  it("passes properties and forwards layout events using the page's v-on binding", async () => {
    // 模拟 LabelPanel 的浅拷贝：包装是普通对象，数组元素及属性仍是响应式代理。
    const objects = reactive([{ id: "object-1", form: { note: "before" } }]);
    const payload = {
      status: true,
      errorMessage: "",
      data: { objects: [...objects] },
    };
    const layout = defineComponent({
      inheritAttrs: false,
      emits: ["state-change"],
      /** 模拟布局通过真实组件事件发送状态，业务数据不依赖管理器 props。 */
      setup(_props, { emit }) {
        return () =>
          h("button", { onClick: () => emit("state-change", payload) }, "send");
      },
    });
    const container = document.createElement("div");
    let exposedProps: Record<string, unknown> = {};
    let requestTime:
      | ((
          payload: undefined,
          callbacks: {
            resolve: (value: unknown) => void;
            reject: (cause: unknown) => void;
          },
        ) => void)
      | undefined;
    let registerMessageHandler: ScenarioRegisterMessageHandler | undefined;
    const app = createApp(() =>
      h(
        ScenarioMessageManager,
        {
          platformType: "label",
          messageEvents: {
            "current-time": {
              type: "CURRENT_TIME",
              target: "scenario",
              request: true,
            },
            "state-change": {
              type: "PLATFORM_STATE_SYNC",
              target: "scenario",
            },
          },
        },
        {
          // toHandlers 是 Vue 编译 v-on 对象绑定时使用的转换，复现页面实际消费方式。
          default: ({
            messageProps,
            messageListeners,
          }: {
            messageProps: Record<string, unknown>;
            messageListeners: Record<string, (value: unknown) => void>;
          }) => {
            exposedProps = messageProps;
            requestTime = messageListeners["current-time"];
            registerMessageHandler =
              messageProps.registerMessageHandler as ScenarioRegisterMessageHandler;
            return h(layout, {
              ...messageProps,
              ...toHandlers(messageListeners),
            });
          },
        },
      ),
    );
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/scenario", component: ScenarioMessageManager }],
    });
    await router.push("/scenario");
    app.use(router);
    app.mount(container);
    try {
      const handler = vi.fn();
      const unregister = registerMessageHandler?.(handler);
      const message = {
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source: "label" as const,
        target: "property" as const,
        type: "PROPERTY_OBJECT_SYNC",
      };
      client.receiveMessage?.(message);
      expect(handler).toHaveBeenCalledWith(message);
      unregister?.();
      client.receiveMessage?.(message);
      expect(handler).toHaveBeenCalledOnce();
      expect(Object.keys(exposedProps).sort()).toEqual([
        "openMessage",
        "registerCollector",
        "registerMessageHandler",
      ]);
      // 请求继续走声明的 messageEvents，回调不进入 SDK payload。
      const resolve = vi.fn();
      const reject = vi.fn();
      requestTime?.(undefined, { resolve, reject });
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      expect(client.request).toHaveBeenLastCalledWith(
        "CURRENT_TIME",
        undefined,
        { target: "scenario" },
      );
      await vi.waitFor(() =>
        expect(resolve).toHaveBeenCalledWith({ time: 1.123 }),
      );
      client.request.mockRejectedValueOnce(new Error("timeout"));
      requestTime?.(undefined, { resolve, reject });
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await vi.waitFor(() =>
        expect(reject).toHaveBeenCalledWith(
          expect.objectContaining({ message: "timeout" }),
        ),
      );
      const annotation = {
        annotationId: "a1",
        annotationName: "annotation",
        annotation: {},
      };
      const info: ScenarioAnnotationsSyncPayload = {
        action: "add",
        annotation,
        annotations: [annotation],
      };
      const receiveAnnotations = vi.fn();
      const unsubscribe = registerMessageHandler?.(receiveAnnotations);
      const annotationMessage = {
        ...message,
        source: "scenario" as const,
        target: "label" as const,
        type: "ANNOTATIONS_SYNC",
        payload: info,
      };
      client.receiveMessage?.(annotationMessage);
      expect(receiveAnnotations).toHaveBeenCalledWith(annotationMessage);
      unsubscribe?.();
      expect(container.textContent).toBe("send");
      container.querySelector("button")!.click();
      await nextTick();
      expect(client.post).toHaveBeenCalledWith("PLATFORM_STATE_SYNC", payload, {
        target: "scenario",
      });
      const sentPayload = client.post.mock.calls.at(-1)![1];
      expect(() => structuredClone(sentPayload)).not.toThrow();
      objects[0]!.form.note = "after";
      expect(sentPayload.data.objects[0].form.note).toBe("before");
    } finally {
      app.unmount();
    }
  });
});
