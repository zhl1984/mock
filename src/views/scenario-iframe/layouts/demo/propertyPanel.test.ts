import { createApp, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PropertyPanel from "./PropertyPanel.vue";
import Antd from "ant-design-vue";
import type { ScenarioRegisterMessageHandler } from "../../type";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../config";

import { createDemoLabels, createDemoObjects } from "./mock";
// jsdom 没有媒体查询，补齐 Ant Design 表单实际依赖的浏览器能力。
beforeEach(() => {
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
  it("属性面板按对象快照回填，编辑带回对象 ID，卸载注销消息", async () => {
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    const unregister = vi.fn();
    const changed = vi.fn();
    const ready = vi.fn();
    const element = document.createElement("div");
    const app = createApp(PropertyPanel, {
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
      const input = element.querySelector<HTMLInputElement>("input.ant-input")!;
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
    } finally {
      app.unmount();
    }
    expect(unregister).toHaveBeenCalledOnce();
  });
});
