import { createApp, defineComponent, h, nextTick } from "vue";

import { afterEach, describe, expect, it, vi } from "vitest";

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

afterEach(() => mountedApps.splice(0).forEach((unmount) => unmount()));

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
});
