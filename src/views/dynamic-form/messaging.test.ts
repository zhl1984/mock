import { createApp, nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import DynamicForm from "./index.vue";
import {
  createDynamicFormMessage,
  type DynamicFormChangePayload,
  type DynamicFormMessage,
} from "@/dynamic-form/protocol";

afterEach(() => vi.unstubAllGlobals());

describe("内嵌属性表单通信", () => {
  it("含多选数组时连续输入仍发送可克隆快照，并保留 false、0 和清空值", async () => {
    const messages: DynamicFormMessage<DynamicFormChangePayload>[] = [];
    // 模拟真实跨窗口的结构化克隆，普通 spy 无法暴露嵌套 Proxy 导致的异常。
    const parent = {
      postMessage: vi.fn(
        (message: DynamicFormMessage<DynamicFormChangePayload>) => {
          messages.push(structuredClone(message));
        },
      ),
    };
    vi.stubGlobal("parent", parent);
    const element = document.createElement("div");
    const app = createApp(DynamicForm);
    app.mount(element);
    try {
      window.dispatchEvent(
        new MessageEvent("message", {
          source: parent as unknown as Window,
          origin: window.location.origin,
          data: createDynamicFormMessage("INIT", {
            objectId: "object-1",
            revision: 3,
            schema: [{ id: "text", name: "文本", type: "TEXT" }],
            values: {
              text: "before",
              tags: ["a", "b"],
              enabled: false,
              count: 0,
            },
          }),
        }),
      );
      await nextTick();
      const input = element.querySelector<HTMLInputElement>("input")!;
      expect(input).not.toBeNull();
      for (const value of ["first", "second", ""]) {
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await nextTick();
      }
      const changes = messages.filter((message) => message.event === "CHANGE");
      expect(changes).toHaveLength(3);
      expect(changes.map((message) => message.payload?.value)).toEqual([
        "first",
        "second",
        "",
      ]);
      expect(changes[0]?.payload?.values.text).toBe("first");
      expect(changes[2]).toMatchObject({
        objectId: "object-1",
        revision: 3,
        payload: {
          values: { text: "", tags: ["a", "b"], enabled: false, count: 0 },
        },
      });
    } finally {
      app.unmount();
    }
  });
});
