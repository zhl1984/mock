import { createApp, h, nextTick, reactive } from "vue";
import { createI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "@/locales/messages/label-template";
import NewLabelRow from "./NewLabelRow.vue";

const cleanups: (() => void)[] = [];
/** 用受控父草稿接收输入，防止确认前另存一份名称造成切换后丢失。 */
function mountRow(showColor = true) {
  const draft = reactive({
    name: "",
    color: showColor ? "#1677ff" : undefined,
    disabled: false,
    showColor,
  });
  const confirm = vi.fn();
  const remove = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    render: () =>
      h(NewLabelRow, {
        ...draft,
        "onUpdate:name": (value: string) => {
          draft.name = value;
        },
        "onUpdate:color": (value: string) => {
          draft.color = value;
        },
        onConfirm: confirm,
        onRemove: remove,
      }),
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
  return { host, draft, confirm, remove };
}
afterEach(() => {
  vi.restoreAllMocks();
  message.destroy();
  cleanups.splice(0).forEach((cleanup) => cleanup());
});

describe("标签区域行内新增", () => {
  it("全局标签只编辑名称，确认后不生成默认颜色", async () => {
    const { host, draft, confirm } = mountRow(false);
    await nextTick();
    expect(host.querySelector('input[type="color"]')).toBeNull();
    const name = host.querySelector<HTMLInputElement>(
      'input[aria-label="新增标签名称"]',
    )!;
    name.value = "天气";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    host
      .querySelector<HTMLButtonElement>('button[aria-label="确认标签"]')!
      .click();
    await nextTick();
    expect(confirm).toHaveBeenCalledOnce();
    expect(draft.color).toBeUndefined();
    expect(draft.name).toBe("天气");
  });
  it("自动聚焦、空名称拦截，颜色与名称输入实时回传，回车确认去除首尾空格", async () => {
    const errorToast = vi.spyOn(message, "error");
    const { host, draft, confirm } = mountRow();
    await nextTick();
    const name = host.querySelector<HTMLInputElement>(
      'input[aria-label="新增标签名称"]',
    )!;
    expect(document.activeElement).toBe(name);
    host
      .querySelector<HTMLButtonElement>('button[aria-label="确认标签"]')!
      .click();
    await nextTick();
    expect(confirm).not.toHaveBeenCalled();
    expect(errorToast).toHaveBeenCalledExactlyOnceWith("请输入标签名称");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    name.value = "  行人  ";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    const color = host.querySelector<HTMLInputElement>('input[type="color"]')!;
    color.value = "#6633ff";
    color.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(draft.name).toBe("  行人  ");
    expect(draft.color).toBe("#6633ff");
    name.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        keyCode: 13,
        bubbles: true,
      }),
    );
    await nextTick();
    expect(confirm).toHaveBeenCalledOnce();
    expect(draft.name).toBe("行人");
  });
  it("未确认行可删除，保存禁用时阻止确认和删除", async () => {
    const { host, draft, confirm, remove } = mountRow();
    host
      .querySelector<HTMLButtonElement>('button[aria-label="删除标签"]')!
      .click();
    expect(remove).toHaveBeenCalledOnce();
    draft.name = "行人";
    draft.disabled = true;
    await nextTick();
    host
      .querySelector<HTMLButtonElement>('button[aria-label="确认标签"]')!
      .click();
    host
      .querySelector<HTMLButtonElement>('button[aria-label="删除标签"]')!
      .click();
    expect(confirm).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledOnce();
    expect(
      host.querySelector<HTMLInputElement>('input[type="color"]')!.disabled,
    ).toBe(true);
  });
});
