import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import AnnotationAttributeSyncModal from "./AnnotationAttributeSyncModal.vue";
import type { ImageAnnotationResult } from "../types";

let dispose = () => {};
beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => {
  dispose();
  document.body.innerHTML = "";
});

/** 真实Ant控件验证逐项选择、范围及确认事件，不依赖模板实现。 */
async function mountModal(shape: ImageAnnotationResult["shape"] = "rectangle") {
  const root = document.createElement("div");
  document.body.append(root);
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const open = ref(true);
  const app = createApp(() =>
    h(AnnotationAttributeSyncModal, {
      open: open.value,
      result: {
        id: "track",
        label: "小轿车",
        order: 1,
        x: 10,
        y: 10,
        width: 20,
        height: 20,
        visible: true,
        isAiSuggestion: false,
        shape,
      },
      currentFrame: 3,
      totalFrames: 16,
      onConfirm,
      onCancel,
    }),
  );
  app.use(Antd).use(i18n).mount(root);
  dispose = () => app.unmount();
  await nextTick();
  return { onConfirm, onCancel, open };
}

/** 按用户看到的文案定位标准按钮。 */
async function clickButton(name: string) {
  const button = [
    ...document.querySelectorAll<HTMLButtonElement>("button"),
  ].find((item) => item.textContent?.replace(/\s/g, "") === name);
  if (!button) throw new Error(`Missing button: ${name}`);
  button.click();
  await nextTick();
}

describe("属性同步配置面板", () => {
  it("默认当前至末帧，不展示全选按钮，手动输入范围并单独选择属性后提交", async () => {
    const { onConfirm } = await mountModal();
    expect(
      document.querySelector<HTMLInputElement>('[aria-label="起始帧"]')?.value,
    ).toBe("3");
    expect(
      [...document.querySelectorAll("button")].some(
        (button) => button.textContent?.trim() === "全选",
      ),
    ).toBe(false);
    const start =
      document.querySelector<HTMLInputElement>('[aria-label="起始帧"]')!;
    start.value = "1";
    start.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const labels = [
      ...document.querySelectorAll<HTMLLabelElement>(".ias-data label"),
    ];
    expect(labels.map((label) => label.textContent?.trim())).toEqual([
      "对象大小",
      "遮挡程度",
      "车牌号",
      "车门打开状态",
    ]);
    for (const label of labels) {
      if (["遮挡程度", "车门打开状态"].includes(label.textContent!.trim())) {
        label.querySelector<HTMLInputElement>("input")!.click();
        await nextTick();
      }
    }
    await clickButton("确认");
    expect(onConfirm).toHaveBeenCalledWith({
      startFrame: 1,
      endFrame: 16,
      size: true,
      attributes: ["licensePlate"],
    });
  });

  it("无勾选或起止顺序错误时不确认，取消不提交，重开恢复默认", async () => {
    const { onConfirm, onCancel, open } = await mountModal();
    for (const input of document.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"]',
    )) {
      if (input.checked) input.click();
      await nextTick();
    }
    await clickButton("确认");
    expect(onConfirm).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("请至少选择一项同步数据");
    await clickButton("取消");
    expect(onCancel).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
    open.value = false;
    await nextTick();
    open.value = true;
    await nextTick();
    const input =
      document.querySelector<HTMLInputElement>('[aria-label="起始帧"]')!;
    input.value = "15";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const end =
      document.querySelector<HTMLInputElement>('[aria-label="结束帧"]')!;
    end.value = "4";
    end.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    await clickButton("确认");
    expect(onConfirm).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("起始帧不能大于结束帧");
  });

  it("固定尺寸点不提供尺寸同步，但保留各项属性选择", async () => {
    const { onConfirm } = await mountModal("point");
    expect(document.querySelector(".ias-data")?.textContent).not.toContain(
      "对象大小",
    );
    await clickButton("确认");
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        size: false,
        attributes: expect.arrayContaining(["licensePlate"]),
      }),
    );
  });
});
