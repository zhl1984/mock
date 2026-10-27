import { createApp, h, nextTick, reactive, type Component } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Antd from "ant-design-vue";
import { i18n } from "@/locales";
import QcForm from "./QcForm.vue";
import QcHistory from "./QcHistory.vue";
import {
  validateQualityForm,
  type QualityFormData,
  type QualityHistoryRecord,
  type QualityTarget,
} from "./qualityComment";

const cleanups: Array<() => void> = [];
const target: QualityTarget = {
  scope: "OBJECT",
  objectId: "object-b",
  objectName: "车辆 B",
  labelId: 1,
  labelName: "车辆",
  annotationIds: ["annotation-b1", "annotation-b2"],
};

/** 挂载真实控件，通过公开 DOM 操作验证父子交互。 */
function mount(component: Component, props: Record<string, unknown>) {
  const element = document.createElement("div");
  document.body.append(element);
  const app = createApp({ render: () => h(component, props) });
  app.use(i18n).use(Antd).mount(element);
  cleanups.push(() => {
    app.unmount();
    element.remove();
  });
  return element;
}

beforeEach(() => {
  // Ant Design 使用浏览器媒体查询，jsdom 中只补齐该浏览器接口。
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.unstubAllGlobals();
});

describe("公共质检表单", () => {
  it("复用 trim 必填和千字边界，并拒绝未知性质", () => {
    expect(validateQualityForm({ content: " \n ", severity: "MUST_FIX" })).toBe(
      "scenarioQuality.validation.required",
    );
    expect(
      validateQualityForm({
        content: ` ${"字".repeat(1000)} `,
        severity: "SUGGESTION",
      }),
    ).toBe("");
    expect(
      validateQualityForm({ content: "字".repeat(1001), severity: "MUST_FIX" }),
    ).toBe("scenarioQuality.validation.maxLength");
    expect(
      validateQualityForm({
        content: "意见",
        severity: "UNKNOWN",
      } as unknown as QualityFormData),
    ).toBe("scenarioQuality.validation.severity");
  });

  it("更新完整模型且不修改原草稿，显示提交错误并支持性质选择", async () => {
    const original: QualityFormData = {
      content: "旧意见",
      severity: "MUST_FIX",
    };
    const update = vi.fn((value: QualityFormData) => {
      props.form = value;
    });
    const props = reactive({
      form: original,
      target,
      validationRequested: true,
      "onUpdate:form": update,
    });
    const element = mount(QcForm, props);
    const textarea = element.querySelector("textarea")!;
    textarea.value = "   ";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(update).toHaveBeenLastCalledWith({
      content: "   ",
      severity: "MUST_FIX",
    });
    expect(original.content).toBe("旧意见");
    expect(element.textContent).toContain("请输入质检意见");
    expect(element.textContent).toContain("0/1000");
    const suggestion = element.querySelector<HTMLInputElement>(
      'input[value="SUGGESTION"]',
    )!;
    suggestion.click();
    await nextTick();
    expect(update).toHaveBeenLastCalledWith({
      content: "   ",
      severity: "SUGGESTION",
    });
    expect(element.textContent).toContain("车辆 B (object-b)");
    expect(element.textContent).not.toContain("annotation-b1");
  });

  it("只读表单禁止编辑且隐藏错误，缺失目标展示空态", () => {
    const update = vi.fn();
    const element = mount(QcForm, {
      form: { content: "", severity: "MUST_FIX" },
      target,
      viewOnly: true,
      validationRequested: true,
      "onUpdate:form": update,
    });
    expect(
      element.querySelector<HTMLTextAreaElement>("textarea")!.disabled,
    ).toBe(true);
    expect(
      [
        ...element.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
      ].every((input) => input.disabled),
    ).toBe(true);
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(update).not.toHaveBeenCalled();
    const empty = mount(QcForm, {});
    expect(empty.querySelector("textarea")).toBeNull();
    expect(empty.textContent).toContain("质检目标未就绪");
  });
});

it("历史展示原始目标快照与已删除状态，选中完整记录交由布局定位或查看", () => {
  const select = vi.fn();
  const record: QualityHistoryRecord = {
    qcId: "qc-b",
    createdAt: "2026-10-22T10:00:00+08:00",
    reviewerName: "张三",
    target,
    annotationId: "annotation-b1",
    objectExists: false,
    content: "边缘需要调整",
    severity: "SUGGESTION",
  };
  const element = mount(QcHistory, { items: [record], onSelect: select });
  expect(element.textContent).toContain("张三");
  expect(element.textContent).toContain("车辆 B (object-b)");
  expect(element.textContent).toContain("建议修改");
  expect(element.textContent).toContain("边缘需要调整");
  expect(element.textContent).toContain("关联对象已不存在");
  element.querySelector<HTMLButtonElement>("button")!.click();
  expect(select).toHaveBeenCalledWith(record);
  expect(mount(QcHistory, {}).textContent).toContain("当前没有质检历史记录");
});
