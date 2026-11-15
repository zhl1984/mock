import { createApp, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PropertyPanel from "./PropertyPanel.vue";
import Antd from "ant-design-vue";
import { createPinia } from "pinia";
import type { ScenarioRegisterMessageHandler } from "../../type";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../config";

import { createDemoLabels, createDemoObjects } from "./mock";
import { createFormDebugLabel, createFormDebugObject } from "./formDebugMock";

const route = vi.hoisted(() => ({ query: {} as Record<string, string> }));
vi.mock("vue-router", () => ({ useRoute: () => route }));

/** 每次挂载真实属性布局，两个模式共用一致的消息与卸载验证环境。 */
function createPropertyApp(props: {
  registerMessageHandler: ScenarioRegisterMessageHandler;
  onPropertyChange?: (payload: {
    objectId: string | number;
    values: Record<string, unknown>;
  }) => void;
  onPropertyReady?: () => void;
}) {
  return createApp(PropertyPanel, props);
}
// jsdom 没有媒体查询，补齐 Ant Design 表单实际依赖的浏览器能力。
beforeEach(() => {
  route.query = {};
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});
afterEach(() => vi.unstubAllGlobals());
describe("Demo property messaging", () => {
  it.each(["demo", "templates"])(
    "%s 属性面板按对象快照回填，编辑带回对象 ID，卸载注销消息",
    async (mode) => {
      route.query.propertyForm = mode;
      let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
      const unregister = vi.fn();
      const changed = vi.fn();
      const ready = vi.fn();
      const element = document.createElement("div");
      const app = createPropertyApp({
        registerMessageHandler: (
          handler: Parameters<ScenarioRegisterMessageHandler>[0],
        ) => {
          receive = handler;
          return unregister;
        },
        onPropertyChange: changed,
        onPropertyReady: ready,
      });
      app.use(Antd);
      app.use(createPinia());
      app.config.globalProperties.$t = (key: string) => key;
      app.mount(element);
      try {
        expect(ready).toHaveBeenCalledOnce();
        for (const object of createDemoObjects().slice(0, 2)) {
          receive?.({
            channel: SCENARIO_MESSAGE_CHANNEL,
            protocolVersion: SCENARIO_PROTOCOL_VERSION,
            source: "label",
            target: "property",
            type: "PROPERTY_OBJECT_SYNC",
            payload: {
              objectId: object.id,
              attributes: createDemoLabels()[0]!.attributes,
              values: object.form,
            },
          });
          await nextTick();
          expect(
            element.querySelector("input.ant-input")?.getAttribute("value"),
          ).toBe(String(object.form["2"]));
        }
        const input =
          element.querySelector<HTMLInputElement>("input.ant-input")!;
        // 每次输入同步发出变化，包含清空；不依赖失焦、保存或下次渲染。
        for (const value of ["u", "updated", ""]) {
          const count = changed.mock.calls.length;
          input.value = value;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          expect(changed).toHaveBeenCalledTimes(count + 1);
          expect(changed).toHaveBeenLastCalledWith({
            objectId: createDemoObjects()[1]!.id,
            values: { "2": value },
          });
          // 即时断言完成后，让输入组件处理完自身的 DOM 更新再继续编辑和卸载。
          await nextTick();
        }
        // 在 label 尚未回传新快照时立刻双向切换，不能退回旧输入或重发 ready。
        input.value = "快速切换保留";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        // 浏览器消息属于后续事件任务，先完成输入控件本次 DOM 更新；不补发 label 快照。
        await nextTick();
        const changeCount = changed.mock.calls.length;
        for (const propertyForm of [
          mode === "demo" ? "templates" : "demo",
          mode,
        ]) {
          receive?.({
            channel: SCENARIO_MESSAGE_CHANNEL,
            protocolVersion: SCENARIO_PROTOCOL_VERSION,
            source: "scenario",
            target: "property",
            type: "PROPERTY_FORM_SWITCH",
            payload: { propertyForm },
          });
          await nextTick();
          expect(
            element.querySelector<HTMLInputElement>("input.ant-input")?.value,
          ).toBe("快速切换保留");
        }
        expect(changed).toHaveBeenCalledTimes(changeCount);
        expect(ready).toHaveBeenCalledOnce();
      } finally {
        app.unmount();
      }
      expect(unregister).toHaveBeenCalledOnce();
    },
  );

  it("新模板回显七类值，真实输入返回原类型，提交错误可展示且清空对象后无旧表单", async () => {
    route.query = { propertyForm: "templates", mode: "annotation" };
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    const changed = vi.fn();
    const element = document.createElement("div");
    document.body.append(element);
    const label = createFormDebugLabel();
    const object = createFormDebugObject();
    const app = createPropertyApp({
      registerMessageHandler: (
        handler: Parameters<ScenarioRegisterMessageHandler>[0],
      ) => {
        receive = handler;
        return () => {};
      },
      onPropertyChange: changed,
    });
    app.use(Antd).use(createPinia());
    app.config.globalProperties.$t = (key: string) => key;
    app.mount(element);
    /** 模拟标签持有的完整快照，回填不应产生编辑事件。 */
    async function sync(
      values: Record<string, unknown> | null,
      showErrors = false,
    ) {
      receive?.({
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source: "label",
        target: "property",
        type: "PROPERTY_OBJECT_SYNC",
        payload: {
          objectId: values ? object.id : null,
          attributes: label.attributes,
          schema: label.schema,
          values,
          showErrors,
        },
      });
      await nextTick();
      await nextTick();
    }
    /** 根据可见字段标题定位实际控件，避免依赖字段排列顺序。 */
    function field(name: string) {
      const result = [
        ...element.querySelectorAll<HTMLElement>(".form-field"),
      ].find((item) =>
        item.querySelector(".field-label")?.textContent?.includes(name),
      );
      if (!result) throw new Error(`未找到字段 ${name}`);
      return result;
    }
    try {
      await sync(object.form);
      expect(changed).not.toHaveBeenCalled();
      expect(
        field("对象类别").querySelector<HTMLInputElement>(
          "input[value=vehicle]",
        )?.checked,
      ).toBe(true);
      expect(field("可见部位").querySelectorAll("input:checked")).toHaveLength(
        2,
      );
      expect(field("遮挡等级").textContent).toContain("无遮挡");
      expect(
        field("行驶速度").querySelector<HTMLInputElement>("input")?.value,
      ).toBe("0");
      expect(field("是否运动").textContent).toContain("否");
      const booleanInputs = field(
        "是否运动",
      ).querySelectorAll<HTMLInputElement>('input[type="radio"]');
      expect(booleanInputs).toHaveLength(2);
      expect(booleanInputs[1]!.checked).toBe(true);
      // 布尔字段改用单选后仍回传布尔值，空值不能误选“否”。
      for (const [index, value] of [true, false].entries()) {
        booleanInputs[index]!.click();
        await nextTick();
        expect(changed).toHaveBeenLastCalledWith({
          objectId: object.id,
          values: { "107": value },
        });
      }
      await sync({ ...object.form, "107": null });
      expect(field("是否运动").querySelectorAll("input:checked")).toHaveLength(
        0,
      );
      await sync(object.form);
      expect(field("采集时间").textContent).toContain("2026-10-21 09:30:15");
      expect(
        field("采集批次").querySelector<HTMLInputElement>("input")?.disabled,
      ).toBe(true);
      expect(
        field("补充说明").querySelector<HTMLInputElement>("input")?.value,
      ).toBe("");

      field("可见部位")
        .querySelector<HTMLInputElement>("input[value=rear]")!
        .click();
      await nextTick();
      expect(changed).toHaveBeenLastCalledWith({
        objectId: object.id,
        values: { "102": ["front", "side", "rear"] },
      });
      const text = field("对象备注").querySelector<HTMLInputElement>("input")!;
      text.value = "";
      text.dispatchEvent(new Event("input", { bubbles: true }));
      expect(changed).toHaveBeenLastCalledWith({
        objectId: object.id,
        values: { "104": "" },
      });
      await sync({ ...object.form, "104": "" }, true);
      expect(field("对象备注").textContent).toContain("该字段不能为空");

      await sync({ ...object.form, "101": "pedestrian" });
      expect(element.textContent).not.toContain("车辆补充信息");
      await sync(null);
      expect(element.querySelector("input")).toBeNull();
    } finally {
      app.unmount();
      element.remove();
    }
  });

  it.each(["view", "quality"])("templates 在 %s 模式下只读", async (mode) => {
    route.query = { propertyForm: "templates", mode };
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    const element = document.createElement("div");
    const app = createPropertyApp({
      registerMessageHandler: (
        handler: Parameters<ScenarioRegisterMessageHandler>[0],
      ) => {
        receive = handler;
        return () => {};
      },
    });
    app.use(Antd).use(createPinia());
    app.config.globalProperties.$t = (key: string) => key;
    app.mount(element);
    try {
      const label = createFormDebugLabel();
      receive?.({
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source: "label",
        target: "property",
        type: "PROPERTY_OBJECT_SYNC",
        payload: {
          objectId: "demo-object-5",
          attributes: label.attributes,
          schema: label.schema,
          values: createFormDebugObject().form,
        },
      });
      await nextTick();
      const inputs = [...element.querySelectorAll<HTMLInputElement>("input")];
      expect(inputs.length).toBeGreaterThan(0);
      expect(inputs.every((input) => input.disabled)).toBe(true);
    } finally {
      app.unmount();
    }
  });
});
