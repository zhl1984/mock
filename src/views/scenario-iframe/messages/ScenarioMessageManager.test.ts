import { createApp, defineComponent, h, nextTick } from "vue";
import { createPinia } from "pinia";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";

import ScenarioMessageManager from "./ScenarioMessageManager.vue";

const mountedApps: Array<() => void> = [];

const LayoutStub = defineComponent({
  emits: ["select-object"],
  setup(_, { emit }) {
    /** 模拟具体布局发出的对象选择事件。 */
    function handleSelectObject() {
      emit("select-object", { objectId: "object-1" });
    }

    return () =>
      h(
        "button",
        { "data-select-object": "true", onClick: handleSelectObject },
        "select",
      );
  },
});

/** 向场景消息管理器派发来自顶级场景窗口的上下文消息。 */
function dispatchContextMessage(payload: unknown) {
  window.dispatchEvent(
    new MessageEvent("message", {
      source: window,
      origin: window.location.origin,
      data: {
        channel: "scenario-annotation",
        protocolVersion: "1.0",
        source: "scenario",
        target: "label",
        type: "SCENARIO_CONTEXT",
        payload,
      },
    }),
  );
}

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.documentElement.classList.remove("theme-light", "theme-dark");
  i18n.global.locale.value = "zh-CN";
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
  }));
});

describe("ScenarioMessageManager", () => {
  it("maps a layout emit to the configured scenario message", async () => {
    const postMessage = vi.spyOn(window.parent, "postMessage");
    const root = defineComponent({
      setup: () => () =>
        h(
          ScenarioMessageManager,
          {
            platformType: "label",
            messageEvents: {
              "select-object": { type: "SELECT_OBJECT", target: "scenario" },
            },
          },
          {
            default: ({ messageListeners }: { messageListeners: object }) =>
              h(LayoutStub, messageListeners),
          },
        ),
    });
    const container = document.createElement("div");
    const app = createApp(root);
    app.use(createPinia());
    app.mount(container);
    mountedApps.push(() => app.unmount());

    container
      .querySelector<HTMLButtonElement>("[data-select-object='true']")
      ?.click();
    await nextTick();

    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "label",
        target: "scenario",
        type: "SELECT_OBJECT",
        payload: { objectId: "object-1" },
      }),
      window.location.origin,
    );
    postMessage.mockRestore();
  });

  it("applies a valid context without passing it to the layout", async () => {
    const receivedProps: Record<string, unknown>[] = [];
    const root = defineComponent({
      setup: () => () =>
        h(
          ScenarioMessageManager,
          { platformType: "label" },
          {
            default: ({
              messageProps,
            }: {
              messageProps: Record<string, unknown>;
            }) => {
              receivedProps.push(messageProps);
              return h("div");
            },
          },
        ),
    });
    const container = document.createElement("div");
    const app = createApp(root);
    app.use(createPinia());
    app.mount(container);
    mountedApps.push(() => app.unmount());

    dispatchContextMessage({ theme: "dark", locale: "zh-CN" });
    await nextTick();

    expect(document.documentElement.classList.contains("theme-dark")).toBe(
      true,
    );
    expect(i18n.global.locale.value).toBe("zh-CN");
    expect(receivedProps.at(-1)).not.toHaveProperty("context");
  });

  it("falls back to light theme and zh-CN without persisting context", async () => {
    const setItem = vi.spyOn(window.localStorage, "setItem");
    const root = defineComponent({
      setup: () => () =>
        h(
          ScenarioMessageManager,
          { platformType: "label" },
          { default: () => h("div") },
        ),
    });
    const container = document.createElement("div");
    const app = createApp(root);
    app.use(createPinia());
    app.mount(container);
    mountedApps.push(() => app.unmount());

    dispatchContextMessage({ theme: "unknown", locale: "en-US" });
    await nextTick();

    expect(document.documentElement.classList.contains("theme-light")).toBe(
      true,
    );
    expect(document.documentElement.classList.contains("theme-dark")).toBe(
      false,
    );
    expect(i18n.global.locale.value).toBe("zh-CN");
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });
});
