import { createApp, h, nextTick, reactive } from "vue";
import type { SetupContext } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { AiLabelMapping } from "@/api/image-annotation-assistance";
import AnnotationAiMappings from "./AnnotationAiMappings.vue";

// 只替换控件皮肤，保留组件本身的新增、选择、删除及父子数据流。
vi.mock("ant-design-vue", async () => {
  const { h } = await import("vue");
  return {
    Button: (props: Record<string, unknown>, { slots }: SetupContext) =>
      h("button", props, slots.default?.()),
    Select: (props: {
      value?: string;
      options: Array<{ value: string; label: string }>;
      disabled?: boolean;
      "aria-label"?: string;
      "onUpdate:value": (value: string) => void;
    }) =>
      h(
        "select",
        {
          value: props.value ?? "",
          disabled: props.disabled,
          "aria-label": props["aria-label"],
          onChange: (event: Event) =>
            props["onUpdate:value"]((event.target as HTMLSelectElement).value),
        },
        [
          h("option", { value: "" }, "请选择"),
          ...props.options.map((option) =>
            h("option", { value: option.value }, option.label),
          ),
        ],
      ),
  };
});
const cleanup: Array<() => void> = [];
afterEach(() => cleanup.splice(0).forEach((dispose) => dispose()));

/** 由父级实际回写v-model，检查完整映射与未完成草稿互不混淆。 */
function mountMappings() {
  const state = reactive({
    value: [
      { sourceLabel: "小轿车", targetLabel: "小轿车" },
    ] as AiLabelMapping[],
    sourceLabels: ["小轿车", "公交车", "行人"],
    disabled: false,
  });
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    setup: () => () =>
      h(AnnotationAiMappings, {
        ...state,
        "onUpdate:value": (value: AiLabelMapping[]) => {
          state.value = value;
        },
      }),
  });
  app.use(i18n).mount(host);
  cleanup.push(() => {
    app.unmount();
    host.remove();
  });
  /** 以无障碍名称操作控件，避免依赖组件内部布局或类名。 */
  async function click(label: string, index = 0) {
    host
      .querySelectorAll<HTMLButtonElement>(`button[aria-label="${label}"]`)
      [index].click();
    await nextTick();
  }
  /** 原生选择事件替代下拉皮肤，覆盖真实update:value路径。 */
  async function select(label: string, value: string) {
    const input = host.querySelector<HTMLSelectElement>(
      `select[aria-label="${label}"]`,
    )!;
    input.value = value;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await nextTick();
  }
  return { state, host, click, select };
}

describe("AI标签映射新增行", () => {
  it("初始无空白行，标题新增支持多行，每行都可删除", async () => {
    const { host, state, click } = mountMappings();
    expect(host.querySelectorAll('select[aria-label="模型标签"]')).toHaveLength(
      0,
    );
    await click("添加映射");
    await click("添加映射");
    expect(host.querySelectorAll('select[aria-label="模型标签"]')).toHaveLength(
      2,
    );
    await click("删除映射");
    expect(host.querySelectorAll('select[aria-label="模型标签"]')).toHaveLength(
      1,
    );
    await click("删除小轿车映射");
    expect(state.value).toEqual([]);
  });
  it("完整选择才提交映射，其他草稿不能重复选择同一模型标签", async () => {
    const { host, state, click, select } = mountMappings();
    await click("添加映射");
    await select("模型标签", "公交车");
    expect(state.value).toHaveLength(1);
    await click("添加映射");
    const second = host.querySelectorAll<HTMLSelectElement>(
      'select[aria-label="模型标签"]',
    )[1];
    expect(Array.from(second.options).map((option) => option.value)).toEqual([
      "",
      "行人",
    ]);
    await select("目标标签", "行人");
    expect(state.value[1]).toEqual({
      sourceLabel: "公交车",
      targetLabel: "行人",
    });
    await click("删除公交车映射");
    expect(
      host.querySelector(
        'select[aria-label="模型标签"] option[value="公交车"]',
      ),
    ).not.toBeNull();
  });
  it("模型切换清理未完成行，忙碌期间禁止新增和删除", async () => {
    const { host, state, click } = mountMappings();
    await click("添加映射");
    state.sourceLabels = ["卡车"];
    await nextTick();
    expect(host.querySelectorAll('select[aria-label="模型标签"]')).toHaveLength(
      0,
    );
    state.disabled = true;
    await nextTick();
    await click("添加映射");
    await click("删除小轿车映射");
    expect(host.querySelectorAll('select[aria-label="模型标签"]')).toHaveLength(
      0,
    );
    expect(state.value).toHaveLength(1);
  });
});
