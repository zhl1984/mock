import { createApp, defineComponent, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import LabelColorPicker from "./LabelColorPicker.vue";

let dispose = () => {};

/** 挂载真实颜色控件，父级回显模拟编辑器草稿的双向绑定。 */
async function mountPicker(initialColor = "#662af5"): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(
    defineComponent({
      setup() {
        const color = ref(initialColor);
        return () =>
          h("div", [
            h(LabelColorPicker, {
              value: color.value,
              "onUpdate:value": (value: string) => (color.value = value),
            }),
            h("output", color.value),
          ]);
      },
    }),
  );
  app.use(i18n).use(Antd).mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  return container;
}

afterEach(() => {
  dispose();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("label color picker", () => {
  it("默认色卡保留原位置，选择后只移动选中状态", async () => {
    const container = await mountPicker();
    const swatches = container.querySelectorAll<HTMLButtonElement>(
      '[role="group"] button[aria-pressed]',
    );
    expect(swatches).toHaveLength(10);
    expect(swatches[0]!.getAttribute("aria-label")).toBe("选择颜色 #c00000");
    expect(swatches[9]!.getAttribute("aria-pressed")).toBe("true");
    swatches[7]!.click();
    await nextTick();
    expect(container.querySelector("output")?.value).toBe("#0070c0");
    expect(swatches[7]!.getAttribute("aria-pressed")).toBe("true");
    expect(swatches[0]!.getAttribute("aria-label")).toBe("选择颜色 #c00000");
    expect(container.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
  });

  it("更多直接触发原生取色器，选色后在第一枚回显", async () => {
    const container = await mountPicker();
    // jsdom 没有浏览器原生调色板，仅替代系统 UI 的打开动作；值更新仍走真实输入事件。
    const nativeClick = vi
      .spyOn(HTMLInputElement.prototype, "click")
      .mockImplementation(() => {});
    container
      .querySelector<HTMLButtonElement>('[aria-label="更多颜色"]')!
      .click();
    await nextTick();
    expect(nativeClick).toHaveBeenCalledOnce();
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    const input = container.querySelector<HTMLInputElement>(
      'input[type="color"]',
    )!;
    expect(input.value).toBe("#662af5");
    input.value = "#3f60ab";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(container.querySelector("output")?.value).toBe("#3f60ab");
    const first = container.querySelector<HTMLButtonElement>(
      '[role="group"] button',
    )!;
    expect(first.getAttribute("aria-label")).toBe("选择颜色 #3f60ab");
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
  });

  it("原生选色后再选默认色，九枚默认色和第一枚自定义色均不移动", async () => {
    const container = await mountPicker();
    const input = container.querySelector<HTMLInputElement>(
      'input[type="color"]',
    )!;
    const fixedBefore = [...container.querySelectorAll('[role="group"] button')]
      .slice(1)
      .map((item) => item.getAttribute("aria-label"));
    // 原生选色恰好与固定红色相同，也只能在第一枚显示选中。
    input.value = "#ff0000";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const swatches = container.querySelectorAll<HTMLButtonElement>(
      '[role="group"] button',
    );
    expect(swatches[0]!.getAttribute("aria-label")).toBe("选择颜色 #ff0000");
    expect(swatches[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(swatches[1]!.getAttribute("aria-pressed")).toBe("false");
    swatches[1]!.click();
    await nextTick();
    expect(swatches[1]!.getAttribute("aria-pressed")).toBe("true");
    expect(swatches[0]!.getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    swatches[7]!.click();
    await nextTick();
    expect(container.querySelector("output")?.value).toBe("#0070c0");
    expect(swatches[7]!.getAttribute("aria-pressed")).toBe("true");
    expect(swatches[0]!.getAttribute("aria-label")).toBe("选择颜色 #ff0000");
    expect(
      [...swatches].slice(1).map((item) => item.getAttribute("aria-label")),
    ).toEqual(fixedBefore);
  });

  it("历史自定义颜色在首次挂载时即回显到第一枚", async () => {
    const container = await mountPicker("#3F60AB");
    const first = container.querySelector<HTMLButtonElement>(
      '[role="group"] button',
    )!;
    expect(first.getAttribute("aria-label")).toBe("选择颜色 #3f60ab");
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(
      container.querySelector<HTMLInputElement>('input[type="color"]')?.value,
    ).toBe("#3f60ab");
    expect(container.querySelector("output")?.value).toBe("#3F60AB");
  });
});
