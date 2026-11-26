import { createApp, h, nextTick, type App, type SetupContext } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import PropertyEntry from "./PropertyEntry.vue";
import { roadLayouts } from "./index";
import type { ScenarioRegisterMessageHandler } from "../../type";
import { i18n } from "@/locales";

const shared = vi.hoisted(() => ({
  attrs: {} as Record<string, unknown>,
  formAttrs: {} as Record<string, unknown>,
}));
vi.mock("@/views/scenario-iframe/api", () => ({ scenarioIframeApi: {} }));
vi.mock("vue-router", () => ({
  useRoute: () => ({
    params: { taskId: "task", itemId: "item" },
    query: { taskMode: "ANNOTATION", itemMode: "1" },
  }),
}));
vi.mock("@/stores/theme", () => ({ useThemeStore: () => ({ isDark: true }) }));
vi.mock("@/utils", async () => ({
  default: (await import("@/utils/lodash")).lodashUtils,
}));
vi.mock("../../templates", () => ({
  SCENARIO_TEMPLATE_COMPONENTS: {
    property: {
      inheritAttrs: false,
      setup(_props: unknown, { attrs }: SetupContext) {
        return () => {
          shared.formAttrs = { ...attrs };
          return null;
        };
      },
    },
    qc: { render: () => null },
  },
}));
vi.mock("./PropertyPanel.vue", () => ({
  default: {
    inheritAttrs: false,
    setup(_props: unknown, { attrs, slots }: SetupContext) {
      return () => {
        shared.attrs = { ...attrs };
        return h("div", [slots.default?.(), slots.quality?.()]);
      };
    },
  },
}));

let app: App | undefined;
let root: HTMLDivElement;
afterEach(() => {
  app?.unmount();
  root?.remove();
});

describe("道路独立属性入口", () => {
  it("使用 property 身份接收属性快照、保留专属权限并注销监听", async () => {
    expect(roadLayouts["pc-property"]?.platformType).toBe("property");
    const ready = vi.fn();
    const change = vi.fn();
    const intent = vi.fn();
    const unregister = vi.fn();
    let handler: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    app = createApp({
      render: () =>
        h(PropertyEntry, {
          registerMessageHandler: (incoming) => {
            handler = incoming;
            return unregister;
          },
          "onProperty-ready": ready,
          "onProperty-change": change,
          "onRoad-intent": intent,
        }),
    });
    app.use(i18n);
    root = document.createElement("div");
    document.body.append(root);
    app.mount(root);
    expect(ready).toHaveBeenCalledTimes(1);
    const payload = {
      context: {
        taskId: "task",
        itemId: "item",
        frameId: "frame",
        revision: 1,
      },
      objectId: "object",
      schema: [],
      values: {},
      readOnly: true,
      propertyPanel: {
        title: "对象",
        source: "",
        annotator: "",
        createdAt: "",
        trackId: "t",
        showTrackId: true,
        showClose: true,
        canQualityComment: true,
      },
    };
    handler?.({
      channel: "scenario-annotation",
      protocolVersion: "1.0",
      source: "scenario",
      target: "property",
      type: "PROPERTY_OBJECT_SYNC",
      payload,
    });
    await nextTick();
    expect(shared.attrs.disabled).toBe(true);
    const events = shared.attrs as {
      onClose: () => void;
      "onTrack-id-change": (value: string) => void;
      "onQuality-comment": () => void;
    };
    (shared.formAttrs.onChange as (values: Record<string, unknown>) => void)({
      value: "blocked",
    });
    events["onTrack-id-change"]("blocked");
    events.onClose();
    events["onQuality-comment"]();
    expect(change).not.toHaveBeenCalled();
    expect(intent.mock.calls.map(([value]) => value.action.type)).toEqual([
      "close-properties",
      "open-quality-comment",
    ]);
    handler?.({
      channel: "scenario-annotation",
      protocolVersion: "1.0",
      source: "scenario",
      target: "property",
      type: "PROPERTY_OBJECT_SYNC",
      payload: {
        ...payload,
        objectId: "next",
        context: { ...payload.context, revision: 2 },
      },
    });
    await nextTick();
    events.onClose();
    events["onQuality-comment"]();
    expect(intent).toHaveBeenCalledTimes(2);
    app.unmount();
    app = undefined;
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(document.body.classList.contains("road-pc-embedded")).toBe(false);
  });
});
