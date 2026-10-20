import { createApp, nextTick } from "vue";
import { expect, it, vi } from "vitest";
import QcForm from "./templates/QcForm.vue";

it("模板清空字段时发出完整模型和变化快照，不修改父级对象，初始化不触发 change", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const original = { annotationId: "annotation-1", opinion: "原意见" };
  const update = vi.fn();
  const change = vi.fn();
  const props = {
    form: original,
    viewOnly: false,
    "onUpdate:form": update,
    onChange: change,
  };
  const app = createApp(QcForm, props);
  const element = document.createElement("div");
  app.mount(element);
  try {
    expect(change).not.toHaveBeenCalled();
    const textarea = element.querySelector("textarea")!;
    textarea.value = "";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(update).toHaveBeenLastCalledWith({
      annotationId: "annotation-1",
      opinion: "",
    });
    expect(change).toHaveBeenLastCalledWith(
      { annotationId: "annotation-1", opinion: "" },
      { opinion: "" },
    );
    expect(original.opinion).toBe("原意见");
  } finally {
    app.unmount();
    vi.unstubAllGlobals();
  }
});
