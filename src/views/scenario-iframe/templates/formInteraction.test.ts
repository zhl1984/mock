import { createApp, h, nextTick, ref, type App, type Component } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import ObjectForm from "./ObjectForm.vue";
import LabelForm from "./LabelForm.vue";
import PropertyForm from "./PropertyForm.vue";

let app: App | undefined;
let host: HTMLDivElement;

// 真实表单依赖浏览器媒体查询，测试只补齐环境，不替换业务控件。
beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
  host = document.createElement("div");
  document.body.append(host);
});

// 每个用例释放 Vue 监听和 DOM，避免表单快照跨用例残留。
afterEach(() => {
  app?.unmount();
  app = undefined;
  host.remove();
  vi.unstubAllGlobals();
});

/** 按操作标题找到真实按钮，避免绑定内部布局结构。 */
function button(title: string) {
  const result = [...host.querySelectorAll("button")].find(
    (item) => item.title === title,
  );
  if (!result) throw new Error(`缺少按钮：${title}`);
  return result;
}

/** 使用同一应用入口挂载实际控件，并统一注册语言包和组件库。 */
function mount(component: Component, props?: Record<string, unknown>) {
  app = createApp(component, props);
  app.use(Antd).use(i18n).mount(host);
}

describe("公共表单编辑边界", () => {
  it("标签前缀插槽与默认名称、数量及标签选择共同工作", async () => {
    const active = vi.fn();
    mount({
      render: () =>
        h(
          LabelForm,
          {
            items: [{ id: 1, label: "车辆", objectCount: 2 }],
            "onActive-change": active,
          },
          {
            prefix: ({ item }: { item: { id: number } }) =>
              h("span", `前缀${item.id}`),
          },
        ),
    });
    await nextTick();
    const header = host.querySelector<HTMLElement>(".ant-collapse-header")!;
    expect(header.textContent?.replace(/\s/g, "")).toContain("前缀1车辆(2)");
    header.click();
    await nextTick();
    expect(active).toHaveBeenCalledExactlyOnceWith(1);
  });

  it.each(["列表", "画布", "取消选择"])(
    "%s 改变选中对象时丢弃未确认名称",
    async (source) => {
      const active = ref<string | null>("first");
      const rename = vi.fn();
      const items = [
        { id: "first", label: "对象一" },
        { id: "second", label: "对象二" },
      ];
      mount({
        render: () =>
          h(ObjectForm, {
            items,
            active: active.value,
            renameEnabled: true,
            onRename: rename,
            "onActive-change": (value: string | number | null) => {
              active.value = value === null ? null : String(value);
            },
          }),
      });
      button(i18n.global.t("scenarioTemplates.rename")).click();
      await nextTick();
      const input = host.querySelector("input")!;
      input.value = "未确认名称";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
      if (source === "列表") button("对象二").click();
      else active.value = source === "画布" ? "second" : null;
      await nextTick();
      expect(host.querySelector("input")).toBeNull();
      expect(rename).not.toHaveBeenCalled();
      expect(items[0]!.label).toBe("对象一");
    },
  );

  it.each(["schema", "attributes"])(
    "%s JSON 只读多行显示，编辑其它字段不改写原值",
    async (mode) => {
      const json = { enabled: false, count: 0, values: [1, 2] };
      const values = { "1": json, "2": "原备注" };
      const changed = vi.fn();
      const fields =
        mode === "schema"
          ? {
              schema: [
                { id: "1", name: "结构属性", type: "JSON" },
                { id: "2", name: "备注", type: "TEXT" },
              ],
            }
          : {
              attributes: [
                {
                  attributeId: 1,
                  attributeName: "结构属性",
                  config: {
                    valueType: "JSON",
                    required: false,
                    readOnly: false,
                  },
                },
                {
                  attributeId: 2,
                  attributeName: "备注",
                  config: {
                    valueType: "TEXT",
                    required: false,
                    readOnly: false,
                  },
                },
              ],
            };
      mount(PropertyForm, { ...fields, values, onChange: changed });
      await nextTick();
      const textarea = host.querySelector("textarea");
      expect(textarea).not.toBeNull();
      expect(textarea?.readOnly).toBe(true);
      expect(textarea?.value).toBe(JSON.stringify(json, null, 2));
      textarea!.value = "不能提交的输入";
      textarea!.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
      expect(changed).not.toHaveBeenCalled();
      const text = host.querySelector("input")!;
      text.value = "新备注";
      text.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
      expect(changed).toHaveBeenCalledExactlyOnceWith({ "2": "新备注" });
      expect(values["1"]).toEqual(json);
    },
  );
});
