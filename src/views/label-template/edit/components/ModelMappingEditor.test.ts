import { createApp, h, nextTick, reactive } from "vue";
import { createI18n } from "vue-i18n";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "@/locales/messages/label-template";
import type {
  TemplateLabel,
  TemplateMapping,
  TemplateModelLabel,
} from "@/types/label-template";
import ModelMappingEditor from "./ModelMappingEditor.vue";

const cleanups: (() => void)[] = [];

/** 真实 Select 配合受控父草稿，验证映射变更不会原地修改传入数组。 */
function mountEditor() {
  const original: TemplateMapping[] = [{ labelId: "car", modelLabelId: "suv" }];
  const state = reactive({
    labels: [
      { id: "car", name: "小轿车", properties: [] },
      { id: "bus", name: "公交车", properties: [] },
    ] as TemplateLabel[],
    candidates: [
      { id: "suv", name: "SUV" },
      { id: "bus-model", name: "Bus" },
      { id: "truck", name: "Truck" },
    ] as TemplateModelLabel[],
    mappings: original,
    disabled: false,
  });
  const changed = vi.fn((value: TemplateMapping[]) => {
    state.mappings = value;
  });
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    render: () =>
      h(ModelMappingEditor, { ...state, "onUpdate:mappings": changed }),
  });
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: { "zh-CN": { labelTemplate: messages } },
    }),
  );
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  return { state, host, original, changed };
}

/** 下拉挂载到 body；等待 Ant Design 的异步弹层后再读取实际候选。 */
async function openSelect(host: HTMLElement, index: number) {
  host
    .querySelectorAll(".ant-select-selector")
    [index]!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await vi.waitFor(() => expect(visibleOptions().length).toBeGreaterThan(0));
}

/** 忽略 Ant Design 为动画暂存的隐藏浮层。 */
function visibleOptions() {
  return [
    ...document.body.querySelectorAll<HTMLElement>(
      ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option",
    ),
  ];
}

/** 通过可见候选文案操作选择。 */
function option(text: string) {
  const result = visibleOptions().find((item) => item.textContent === text);
  expect(result).toBeDefined();
  return result!;
}

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

describe("模型标签对应关系", () => {
  it("候选和已选项显示标签名与模型名，跨模型同名候选按各自 ID 提交", async () => {
    const { host, state } = mountEditor();
    state.candidates = [
      { id: "101", name: "车辆", modelId: "1", modelName: "车辆检测" },
      { id: "201", name: "车辆", modelId: "2", modelName: "车辆分割" },
    ];
    state.mappings = [];
    await nextTick();
    await openSelect(host, 0);
    expect(visibleOptions().map((item) => item.textContent)).toEqual([
      "车辆 (车辆检测)",
      "车辆 (车辆分割)",
    ]);
    const input = host.querySelector<HTMLInputElement>(
      'input[role="combobox"]',
    )!;
    input.value = "车辆";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(visibleOptions()).toHaveLength(2));
    visibleOptions()[1]!.click();
    await nextTick();
    expect(state.mappings).toEqual([
      { labelId: "car", modelLabelId: "201", modelLabelName: "车辆" },
    ]);
    expect(host.querySelector(".ant-select-selection-item")?.textContent).toBe(
      "车辆 (车辆分割)",
    );
  });

  it("失效历史候选按快照回显且不泄漏为其他行候选，允许清除", async () => {
    const { host, state } = mountEditor();
    state.candidates = [{ id: "201", name: "当前车辆" }];
    state.mappings = [
      { labelId: "car", modelLabelId: "101", modelLabelName: "历史车辆" },
    ];
    await nextTick();
    expect(
      host.querySelectorAll(".ant-select-selection-item")[0]?.textContent,
    ).toBe("历史车辆");
    await openSelect(host, 1);
    expect(visibleOptions().map((item) => item.textContent)).toEqual([
      "当前车辆",
    ]);
    host
      .querySelectorAll<HTMLInputElement>('input[role="combobox"]')[1]!
      .blur();
    await nextTick();
    await openSelect(host, 0);
    expect(
      option("历史车辆").classList.contains("ant-select-item-option-disabled"),
    ).toBe(true);
    host
      .querySelector<HTMLElement>(".ant-select-clear")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    expect(state.mappings).toEqual([]);
  });

  it("当前行正常回显，其他行禁选已占候选，部分选择更新草稿且不修改原数组", async () => {
    const { host, state, original, changed } = mountEditor();
    expect(host.textContent).toContain("SUV");
    await openSelect(host, 1);
    const occupied = option("SUV（已匹配：小轿车）");
    expect(occupied.classList.contains("ant-select-item-option-disabled")).toBe(
      true,
    );
    occupied.click();
    await nextTick();
    expect(changed).not.toHaveBeenCalled();
    option("Bus").click();
    await nextTick();
    expect(state.mappings).toEqual([
      { labelId: "car", modelLabelId: "suv" },
      { labelId: "bus", modelLabelId: "bus-model", modelLabelName: "Bus" },
    ]);
    expect(original).toEqual([{ labelId: "car", modelLabelId: "suv" }]);
  });

  it("清除只移除当前行并释放候选，名称变化及时更新占用提示", async () => {
    const { host, state } = mountEditor();
    state.labels[0]!.name = "轿车新名";
    await nextTick();
    await openSelect(host, 1);
    expect(option("SUV（已匹配：轿车新名）")).toBeDefined();
    // 清除已有选择不会添加空映射，也不要求另一行先完成匹配。
    host
      .querySelector<HTMLElement>(".ant-select-clear")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    expect(state.mappings).toEqual([]);
    await openSelect(host, 1);
    expect(
      option("SUV").classList.contains("ant-select-item-option-disabled"),
    ).toBe(false);
    option("SUV").click();
    await nextTick();
    expect(state.mappings).toEqual([
      { labelId: "bus", modelLabelId: "suv", modelLabelName: "SUV" },
    ]);
  });

  it("改选模型时名称快照跟随新候选更新", async () => {
    const { host, state } = mountEditor();
    state.mappings[0]!.modelLabelName = "旧名称";
    await openSelect(host, 0);
    option("Truck").click();
    await nextTick();
    expect(state.mappings).toEqual([
      { labelId: "car", modelLabelId: "truck", modelLabelName: "Truck" },
    ]);
  });

  it("搜索按标签名称过滤，删标签释放占用，保存态禁止选择", async () => {
    const { host, state, changed } = mountEditor();
    state.labels = state.labels.filter((label) => label.id !== "car");
    await nextTick();
    await openSelect(host, 0);
    expect(
      option("SUV").classList.contains("ant-select-item-option-disabled"),
    ).toBe(false);
    const input = host.querySelector<HTMLInputElement>(
      'input[role="combobox"]',
    )!;
    input.value = "truck";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(visibleOptions()).toHaveLength(1));
    expect(option("Truck")).toBeDefined();
    state.disabled = true;
    await nextTick();
    expect(input.disabled).toBe(true);
    expect(changed).not.toHaveBeenCalled();
  });
});
