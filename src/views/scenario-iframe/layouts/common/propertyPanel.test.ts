import {
  createApp,
  h,
  nextTick,
  shallowRef,
  type App,
  type SetupContext,
} from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import PropertyPanel from "./PropertyPanel.vue";
import type {
  ScenarioRegisterCollector,
  ScenarioRegisterMessageHandler,
} from "../../type";

const captured = vi.hoisted(() => ({ attrs: {} as Record<string, unknown> }));
vi.mock("@/views/scenario-iframe/api", () => ({ scenarioIframeApi: {} }));
vi.mock("vue-router", () => ({
  useRoute: () => ({
    params: { taskId: "1", itemId: "2" },
    query: { mode: "annotation" },
  }),
}));
vi.mock("@/stores/theme", () => ({ useThemeStore: () => ({ isDark: false }) }));
vi.mock("../../templates", () => ({
  SCENARIO_TEMPLATE_COMPONENTS: {
    property: {
      inheritAttrs: false,
      setup(_props: unknown, { attrs }: SetupContext) {
        return () => {
          captured.attrs = { ...attrs };
          return h("input", {
            value: (attrs.values as Record<string, unknown>)?.name ?? "",
          });
        };
      },
    },
    qc: { render: () => null },
  },
}));
let app: App | undefined;
let root: HTMLDivElement;
afterEach(() => {
  app?.unmount();
  app = undefined;
  root?.remove();
});

/** 挂载真实公共入口，字段控件替身仅用于观察数据和事件。 */
function mount(render: () => ReturnType<typeof h>) {
  root = document.createElement("div");
  document.body.append(root);
  app = createApp({ render });
  app.use(i18n);
  app.mount(root);
}

describe("公共属性面板兼容入口", () => {
  it("默认模式保留标签消息、就绪、字段补丁和质检收集注册", async () => {
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    const unregister = vi.fn();
    const unregisterCollector = vi.fn();
    const collector = vi.fn<ScenarioRegisterCollector>(
      () => unregisterCollector,
    );
    const ready = vi.fn();
    const change = vi.fn();
    mount(() =>
      h(PropertyPanel, {
        registerMessageHandler: (handler) => {
          receive = handler;
          return unregister;
        },
        registerCollector: collector,
        "onProperty-ready": ready,
        "onProperty-change": change,
      }),
    );
    expect(ready).toHaveBeenCalledTimes(1);
    expect(collector.mock.calls[0]?.[0]).toBe("quality-submit");
    receive?.({
      channel: "scenario-annotation",
      protocolVersion: "1.0",
      source: "label",
      target: "property",
      type: "PROPERTY_OBJECT_SYNC",
      payload: { objectId: "a", schema: [], values: { name: "甲" } },
    });
    await nextTick();
    expect(root.querySelector("input")?.value).toBe("甲");
    (captured.attrs.onChange as (value: object) => void)({ name: "乙" });
    expect(change).toHaveBeenCalledWith({
      objectId: "a",
      values: { name: "乙" },
    });
    app?.unmount();
    app = undefined;
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(unregisterCollector).toHaveBeenCalledTimes(1);
  });

  it("受控模式复用公共字段且不注册旧消息，连续回填保持输入节点和焦点", async () => {
    const view = shallowRef({
      schema: [],
      values: { name: "甲" },
      disabled: false,
      theme: "dark" as const,
    });
    const register = vi.fn();
    const collector = vi.fn();
    const ready = vi.fn();
    const change = vi.fn();
    mount(() =>
      h(
        PropertyPanel,
        {
          controlledView: view.value,
          registerMessageHandler: register,
          registerCollector: collector,
          "onProperty-ready": ready,
          onChange: change,
        },
        { layout: ({ form }: { form: object }) => h("article", [h(form)]) },
      ),
    );
    expect(register).not.toHaveBeenCalled();
    expect(collector).not.toHaveBeenCalled();
    expect(ready).not.toHaveBeenCalled();
    const input = root.querySelector("input")!;
    input.focus();
    const oldChange = captured.attrs.onChange as (value: object) => void;
    oldChange({ name: "乙" });
    expect(change).toHaveBeenLastCalledWith({ name: "乙" });
    view.value = { ...view.value, values: { name: "乙" } };
    await nextTick();
    expect(root.querySelector("input")).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("乙");
    oldChange({ name: "过期" });
    expect(change).toHaveBeenCalledTimes(1);
    view.value = { ...view.value, disabled: true };
    await nextTick();
    (captured.attrs.onChange as (value: object) => void)({ name: "禁止" });
    expect(change).toHaveBeenCalledTimes(1);
  });
});
