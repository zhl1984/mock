import { createApp, h, nextTick, ref } from "vue";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TemplateProperty } from "@/types/label-template";
import propertyMessages from "@/locales/messages/label-template-property";
import PropertyEditor from "./PropertyEditor.vue";

const cleanups: Array<() => void> = [];

/** 提供显式空默认值，避免测试自身依赖生产初始化实现。 */
function property(patch: Partial<TemplateProperty> = {}): TemplateProperty {
  return {
    id: "p1",
    name: "属性",
    type: "text",
    required: false,
    readonly: false,
    defaultValue: null,
    ...patch,
  };
}

/** 父级受控草稿跟随事件整体替换，验证真实输入能回传且不直接变更初始对象。 */
function mountEditor(initial: TemplateProperty[]) {
  const properties = ref(initial);
  const errorPropertyId = ref<string>();
  const disabled = ref(false);
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    render: () =>
      h(PropertyEditor, {
        properties: properties.value,
        errorPropertyId: errorPropertyId.value,
        disabled: disabled.value,
        "onUpdate:properties": (value: TemplateProperty[]) => {
          properties.value = value;
        },
      }),
  });
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: {
        "zh-CN": { labelTemplate: { editor: { property: propertyMessages } } },
      },
    }),
  );
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  return { host, properties, errorPropertyId, disabled };
}

/** 输入真实 DOM 值并等候受控组件回显。 */
async function fill(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await nextTick();
}

beforeEach(() => {
  // 普通 HTTP 不提供 randomUUID；新增属性和枚举项仍须正常更新受控草稿。
  vi.stubGlobal("crypto", {
    getRandomValues: crypto.getRandomValues.bind(crypto),
  });
  // Ant 控件栅格依赖媒体查询；jsdom 没有浏览器原生实现。
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
});
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("模板属性编辑", () => {
  it("只展开一个属性，切换或全部收起后保留未保存配置", async () => {
    const { host, properties } = mountEditor([
      property({ id: "p1", defaultValue: "原内容" }),
      property({ id: "p2" }),
    ]);
    const first = host.querySelector('[data-property-id="p1"]')!;
    const second = host.querySelector('[data-property-id="p2"]')!;
    expect(host.querySelectorAll('[aria-expanded="true"]')).toHaveLength(1);
    expect(first.querySelector('[aria-expanded="true"]')).not.toBeNull();
    const input = first.querySelector<HTMLInputElement>(
      'input[placeholder="未设置默认值"]',
    )!;
    await fill(input, "未保存内容");
    second.querySelector<HTMLButtonElement>("[aria-expanded]")!.click();
    await nextTick();
    expect(host.querySelectorAll('[aria-expanded="true"]')).toHaveLength(1);
    expect(first.querySelector('[aria-expanded="false"]')).not.toBeNull();
    expect(second.querySelector('[aria-expanded="true"]')).not.toBeNull();
    second.querySelector<HTMLButtonElement>("[aria-expanded]")!.click();
    await nextTick();
    expect(host.querySelectorAll('[aria-expanded="true"]')).toHaveLength(0);
    first.querySelector<HTMLButtonElement>("[aria-expanded]")!.click();
    await nextTick();
    expect(input.value).toBe("未保存内容");
    expect(properties.value[0]!.defaultValue).toBe("未保存内容");
  });

  it("新增和错误定位只展开目标属性，删除展开项后全部收起", async () => {
    const { host, properties, errorPropertyId } = mountEditor([property()]);
    host.querySelector<HTMLButtonElement>('[aria-label="新增属性"]')!.click();
    await nextTick();
    const addedId = properties.value[1]!.id;
    expect(host.querySelectorAll('[aria-expanded="true"]')).toHaveLength(1);
    expect(
      host.querySelector(
        `[data-property-id="${addedId}"] [aria-expanded="true"]`,
      ),
    ).not.toBeNull();
    errorPropertyId.value = "p1";
    await nextTick();
    await nextTick();
    expect(host.querySelectorAll('[aria-expanded="true"]')).toHaveLength(1);
    expect(
      host.querySelector('[data-property-id="p1"] [aria-expanded="true"]'),
    ).not.toBeNull();
    host
      .querySelector<HTMLButtonElement>(
        '[data-property-id="p1"] [aria-label="删除属性"]',
      )!
      .click();
    await nextTick();
    expect(properties.value.map((item) => item.id)).toEqual([addedId]);
    expect(host.querySelectorAll('[aria-expanded="true"]')).toHaveLength(0);
  });

  it("枚举多选支持勾选、逐项取消及删除，关闭恢复单选，保存期间不能更改", async () => {
    const { host, properties, disabled } = mountEditor([
      property({
        type: "enum",
        defaultValue: "a",
        options: ["a", "b"].map((id) => ({
          id,
          name: id,
          value: id,
          description: "",
        })),
      }),
    ]);
    const toggle = host.querySelector<HTMLButtonElement>(
      '[aria-label="是否多选"]',
    )!;
    toggle.click();
    await nextTick();
    expect(properties.value[0]!.defaultValue).toEqual(["a"]);
    const checks = host.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"]',
    );
    expect(checks).toHaveLength(2);
    checks[1]!.click();
    await nextTick();
    expect(properties.value[0]!.defaultValue).toEqual(["a", "b"]);
    checks[0]!.click();
    await nextTick();
    expect(properties.value[0]!.defaultValue).toEqual(["b"]);
    checks[0]!.click();
    await nextTick();
    toggle.click();
    await nextTick();
    expect(properties.value[0]!.defaultValue).toBe("a");
    expect(host.querySelectorAll('input[type="radio"]')).toHaveLength(2);
    toggle.click();
    await nextTick();
    host
      .querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[1]!
      .click();
    await nextTick();
    disabled.value = true;
    await nextTick();
    toggle.click();
    expect(properties.value[0]!.multiple).toBe(true);
    expect(
      host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.disabled,
    ).toBe(true);
    disabled.value = false;
    await nextTick();
    host.querySelector<HTMLButtonElement>('[aria-label="删除枚举项"]')!.click();
    await nextTick();
    expect(properties.value[0]!.defaultValue).toEqual(["b"]);
    host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    await nextTick();
    expect(properties.value[0]!.defaultValue).toBeNull();
    expect(
      host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked,
    ).toBe(false);
  });
  it("各类型隐藏只读配置，编辑名称和必填时保留后端只读值", async () => {
    const initial = (
      ["text", "number", "date", "boolean", "enum", "json"] as const
    ).map((type, index) =>
      property({ id: type, type, readonly: index % 2 === 0 }),
    );
    const { host, properties } = mountEditor(initial);
    expect(host.querySelector('[aria-label="是否只读"]')).toBeNull();
    for (const row of host.querySelectorAll("[data-property-id]")) {
      await fill(
        row.querySelector<HTMLInputElement>('input[aria-label="属性名称"]')!,
        "新名称",
      );
      row.querySelector<HTMLButtonElement>('[aria-label="是否必填"]')!.click();
      await nextTick();
    }
    expect(properties.value.every((item) => item.required)).toBe(true);
    expect(properties.value.map((item) => item.readonly)).toEqual(
      initial.map((item) => item.readonly),
    );
    expect(initial.every((item) => !item.required)).toBe(true);
    const firstRow = host.querySelector('[data-property-id="text"]')!;
    firstRow
      .querySelector<HTMLButtonElement>('[aria-label="收起属性配置"]')!
      .click();
    await nextTick();
    const required = firstRow.querySelector<HTMLButtonElement>(
      '[aria-label="是否必填"]',
    )!;
    expect(required.getAttribute("aria-checked")).toBe("true");
    required.click();
    await nextTick();
    expect(properties.value[0]!.required).toBe(false);
    expect(properties.value[0]!.readonly).toBe(true);
  });

  it("JSON 属性仅展示说明，其他编辑不会清空后端已有默认值或只读字段", async () => {
    const { host, properties } = mountEditor([
      property({
        type: "json",
        readonly: true,
        defaultValue: '{"enabled":true}',
      }),
    ]);
    expect(host.textContent).toContain(
      "JSON 类型由标注端按结构录入，不设置默认值。",
    );
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.querySelector('input[placeholder="未设置默认值"]')).toBeNull();
    await fill(
      host.querySelector<HTMLInputElement>('input[aria-label="属性名称"]')!,
      "结构数据",
    );
    host.querySelector<HTMLButtonElement>('[aria-label="是否必填"]')!.click();
    await nextTick();
    expect(properties.value[0]).toMatchObject({
      name: "结构数据",
      required: true,
      readonly: true,
      defaultValue: '{"enabled":true}',
    });
  });

  it("枚举逐行插入不改变原顺序和默认关联，删空后仍能新增", async () => {
    const { host, properties, disabled } = mountEditor([
      property({
        type: "enum",
        readonly: true,
        defaultValue: "b",
        options: ["a", "b"].map((id) => ({
          id,
          name: id,
          value: id,
          description: "",
        })),
      }),
    ]);
    host.querySelector<HTMLButtonElement>('[aria-label="添加枚举项"]')!.click();
    await nextTick();
    const options = properties.value[0]!.options!;
    expect(options.map((item) => item.name)).toEqual(["a", "", "b"]);
    expect(options[1]!.id).not.toBe("a");
    expect(options[1]!.id).not.toBe("b");
    expect(properties.value[0]!.defaultValue).toBe("b");
    expect(properties.value[0]!.readonly).toBe(true);
    disabled.value = true;
    await nextTick();
    host.querySelector<HTMLButtonElement>('[aria-label="添加枚举项"]')!.click();
    expect(properties.value[0]!.options).toHaveLength(3);
    disabled.value = false;
    await nextTick();
    for (let index = 0; index < 3; index += 1) {
      host
        .querySelector<HTMLButtonElement>('[aria-label="删除枚举项"]')!
        .click();
      await nextTick();
    }
    expect(properties.value[0]!.defaultValue).toBeNull();
    const add = [...host.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("添加枚举项"),
    )!;
    add.click();
    await nextTick();
    expect(properties.value[0]!.options).toHaveLength(1);
  });
  it("数值 0 可编辑并在折叠后保留，父级初始对象不被修改，保存禁用时不能新增", async () => {
    const initial = property({
      type: "number",
      defaultValue: 12,
      min: 0,
      max: 20,
    });
    const { host, properties, disabled } = mountEditor([initial]);
    await nextTick();
    const input = host.querySelector<HTMLInputElement>(
      'input[placeholder="未设置默认值"]',
    );
    expect(input).not.toBeNull();
    await fill(input!, "0");
    expect(properties.value[0]?.defaultValue).toBe(0);
    expect(initial.defaultValue).toBe(12);
    host
      .querySelector<HTMLButtonElement>('[aria-label="收起属性配置"]')
      ?.click();
    await nextTick();
    host
      .querySelector<HTMLButtonElement>('[aria-label="展开属性配置"]')
      ?.click();
    await nextTick();
    expect(input?.value).toBe("0");
    disabled.value = true;
    await nextTick();
    host.querySelector<HTMLButtonElement>('[aria-label="新增属性"]')?.click();
    expect(properties.value).toHaveLength(1);
  });

  it("枚举改值保持默认项关联，删除默认项时清空，初始嵌套选项不变", async () => {
    const initial = property({
      type: "enum",
      defaultValue: "o1",
      options: [{ id: "o1", name: "项目", value: "a", description: "说明" }],
    });
    const { host, properties } = mountEditor([initial]);
    await nextTick();
    const input = host.querySelector<HTMLInputElement>(
      'input[aria-label="枚举值"]',
    );
    await fill(input!, "b");
    expect(properties.value[0]?.defaultValue).toBe("o1");
    expect(properties.value[0]?.options?.[0]?.value).toBe("b");
    expect(initial.options?.[0]?.value).toBe("a");
    host.querySelector<HTMLButtonElement>('[aria-label="删除枚举项"]')?.click();
    await nextTick();
    expect(properties.value[0]?.defaultValue).toBeNull();
    expect(properties.value[0]?.options).toEqual([]);
  });

  it("布尔 false 回显为否，错误定位会展开被收起的属性", async () => {
    const { host, errorPropertyId } = mountEditor([
      property({ type: "boolean", defaultValue: false }),
    ]);
    await nextTick();
    expect(host.textContent).toContain("否（false）");
    host
      .querySelector<HTMLButtonElement>('[aria-label="收起属性配置"]')
      ?.click();
    await nextTick();
    expect(host.querySelector('[aria-label="展开属性配置"]')).not.toBeNull();
    errorPropertyId.value = "p1";
    await nextTick();
    await nextTick();
    expect(host.querySelector('[aria-label="收起属性配置"]')).not.toBeNull();
  });
});
