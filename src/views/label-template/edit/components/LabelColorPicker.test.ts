import { createApp, h, nextTick, ref } from "vue";
import { createI18n } from "vue-i18n";
import { afterEach, describe, expect, it, vi } from "vitest";
import colors from "@/locales/messages/label-template-color";
import LabelColorPicker from "./LabelColorPicker.vue";

const cleanups: Array<() => void> = [];

/** 使用真实受控回写，验证点选结果和后端颜色回显保持一致。 */
function mountPicker(initial?: string) {
  const value = ref(initial);
  const disabled = ref(false);
  const update = vi.fn((color: string) => {
    value.value = color;
  });
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    render: () =>
      h(LabelColorPicker, {
        value: value.value,
        disabled: disabled.value,
        "onUpdate:value": update,
      }),
  });
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: {
        "zh-CN": { labelTemplate: { editor: { colors } } },
      },
    }),
  );
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  return { host, value, disabled, update };
}

/** 模拟原生调色盘选择结束；不依赖 jsdom 未实现的系统弹窗。 */
async function chooseCustom(host: HTMLElement, color: string) {
  const input = host.querySelector<HTMLInputElement>('input[type="color"]')!;
  input.value = color;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await nextTick();
}

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
});

describe("标签颜色选择", () => {
  it("预设色点击回传颜色，默认蓝色和大写回显均正确勾选", async () => {
    const { host, value } = mountPicker("#0070C0");
    expect(
      host.querySelector('[aria-label="蓝色"]')?.getAttribute("aria-pressed"),
    ).toBe("true");
    host.querySelector<HTMLButtonElement>('[aria-label="红色"]')!.click();
    await nextTick();
    expect(value.value).toBe("#ff0000");
    expect(host.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    expect(
      host.querySelector('[aria-label="红色"]')?.getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("更多触发调色盘，自定义色选择和后端回显均显示选中项", async () => {
    const { host, value } = mountPicker("#123456");
    expect(host.querySelector('[aria-label="自定义颜色"]')).not.toBeNull();
    const input = host.querySelector<HTMLInputElement>('input[type="color"]')!;
    const open = vi.spyOn(input, "click");
    Array.from(host.querySelectorAll("button"))
      .find((button) => button.textContent === "更多")!
      .click();
    expect(open).toHaveBeenCalledOnce();
    await chooseCustom(host, "#987654");
    expect(value.value).toBe("#987654");
    expect(host.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    expect(
      host
        .querySelector('[aria-label="自定义颜色"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    value.value = "#0070c0";
    await nextTick();
    expect(host.querySelector('[aria-label="自定义颜色"]')).toBeNull();
    expect(host.textContent).not.toContain("#");
  });

  it("空颜色不擅自补值，禁用后迟到的调色盘事件不修改草稿", async () => {
    const { host, value, disabled, update } = mountPicker();
    expect(value.value).toBeUndefined();
    expect(update).not.toHaveBeenCalled();
    expect(host.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);
    disabled.value = true;
    await nextTick();
    host.querySelector<HTMLButtonElement>('[aria-label="红色"]')!.click();
    await chooseCustom(host, "#987654");
    expect(update).not.toHaveBeenCalled();
    expect(
      Array.from(host.querySelectorAll("button")).every(
        (button) => button.disabled,
      ),
    ).toBe(true);
  });
});
