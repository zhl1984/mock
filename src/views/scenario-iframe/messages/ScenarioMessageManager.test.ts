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

const client = vi.hoisted(() => ({
  post: vi.fn(),
  destroy: vi.fn(),
  receive: undefined as PlatformMessageClientOptions["onAnnotationsSync"],
  receiveMessage: undefined as PlatformMessageClientOptions["onMessage"],
}));
vi.mock("./platform", () => ({
  PlatformMessageClient: class {
    /** 保留入站回调以验证消息载荷被完整传给布局。 */
    constructor(options: PlatformMessageClientOptions) {
      client.receive = options.onAnnotationsSync;
      client.receiveMessage = options.onMessage;
    }
    post = client.post;
    destroy = client.destroy;
  },
}));
vi.mock("@/stores/theme", () => ({
  useThemeStore: () => ({ setRuntimeThemeMode: vi.fn() }),
}));
vi.mock("@/locales", () => ({ setLocale: vi.fn() }));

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
      props: {
        taskId: { type: String, default: "" },
        annotationInfo: { type: Object, default: null },
      },
      emits: ["state-change"],
      /** 模拟布局读取入站属性，并通过真实组件事件发送状态。 */
      setup(props, { emit }) {
        return () =>
          h(
            "button",
            { onClick: () => emit("state-change", payload) },
            `${props.taskId}:${JSON.stringify(props.annotationInfo)}`,
          );
      },
    });
    const container = document.createElement("div");
    let registerMessageHandler: ScenarioRegisterMessageHandler | undefined;
    const app = createApp(() =>
      h(
        ScenarioMessageManager,
        {
          platformType: "label",
          taskId: "task-1",
          messageEvents: {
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
      expect(container.textContent).toBe("task-1:null");
      const annotation = {
        annotationId: "a1",
        annotationName: "标注",
        annotation: {},
      };
      const info: ScenarioAnnotationsSyncPayload = {
        action: "add",
        annotation,
        annotations: [annotation],
      };
      client.receive!(info);
      await nextTick();
      expect(container.textContent).toBe(`task-1:${JSON.stringify(info)}`);
      // 保持列表引用不变，只更换动作，布局仍应收到完整的新信息。
      const updated = { ...info, action: "update" as const };
      client.receive!(updated);
      await nextTick();
      expect(container.textContent).toBe(`task-1:${JSON.stringify(updated)}`);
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
