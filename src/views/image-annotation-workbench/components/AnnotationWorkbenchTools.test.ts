import { createApp, nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { message } from "ant-design-vue";
import { i18n } from "@/locales";
import AnnotationWorkbenchTools from "./AnnotationWorkbenchTools.vue";

const unmounts: Array<() => void> = [];

/** 挂载真实弹窗，验证搜索及关闭交互而非模板源码。 */
function mountTools() {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(AnnotationWorkbenchTools, { light: true });
  app.use(i18n).mount(container);
  unmounts.push(() => app.unmount());
  return container;
}

afterEach(() => {
  unmounts.splice(0).forEach((unmount) => unmount());
  message.destroy();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "fullscreenElement");
  Reflect.deleteProperty(document, "exitFullscreen");
  Reflect.deleteProperty(document.documentElement, "requestFullscreen");
});

describe("AnnotationWorkbenchTools", () => {
  it("帮助展示五组中文条目并移除指定快捷键，支持搜索、空结果和重新打开重置", async () => {
    const container = mountTools();
    container.querySelector<HTMLButtonElement>('[aria-label="帮助"]')!.click();
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".ahp-group")).toHaveLength(5),
    );
    expect(container.querySelectorAll(".ahp-shortcut")).toHaveLength(20);
    const deleteShortcut = [
      ...container.querySelectorAll(".ahp-shortcut"),
    ].find(
      (row) => row.querySelector(".ahp-label")?.textContent === "删除对象",
    );
    expect(
      [...deleteShortcut!.querySelectorAll("kbd")].map(
        (key) => key.textContent,
      ),
    ).toEqual(["Backspace", "Delete"]);
    const labels = [...container.querySelectorAll(".ahp-label")].map(
      (item) => item.textContent,
    );
    for (const removed of [
      "全局标签",
      "裁剪",
      "水平对齐",
      "垂直对齐",
      "修改类别",
      "调整尺寸",
      "空心显示",
    ]) {
      expect(labels).not.toContain(removed);
    }
    for (const [label, key] of [
      ["选择工具", "1"],
      ["矩形工具", "2"],
      ["多边形工具", "3"],
      ["线段工具", "4"],
      ["立体框工具", "5"],
      ["骨骼点工具", "6"],
      ["点工具", "7"],
    ]) {
      const shortcut = [...container.querySelectorAll(".ahp-shortcut")].find(
        (row) => row.querySelector(".ahp-label")?.textContent === label,
      );
      expect(shortcut?.querySelector("kbd")?.textContent).toBe(key);
    }
    const input = container.querySelector<HTMLInputElement>(
      '[aria-label="输入关键词"]',
    )!;
    input.value = "矩形";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(container.querySelectorAll(".ahp-shortcut")).toHaveLength(1);
    expect(container.querySelector(".ahp-shortcut")?.textContent).toContain(
      "矩形工具",
    );
    input.value = "page down";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(container.querySelector(".ahp-shortcut")?.textContent).toContain(
      "下一样本",
    );
    input.value = "does-not-exist";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(container.textContent).toContain("未找到匹配的快捷键");
    container.querySelector<HTMLButtonElement>(".ant-modal-close")!.click();
    await nextTick();
    expect(
      container
        .querySelector('[aria-label="帮助"]')
        ?.getAttribute("aria-expanded"),
    ).toBe("false");
    container.querySelector<HTMLButtonElement>('[aria-label="帮助"]')!.click();
    await nextTick();
    expect(container.querySelectorAll(".ahp-shortcut")).toHaveLength(20);
  });

  it("全屏请求、退出及浏览器外部退出同步按钮，卸载移除监听", async () => {
    let fullscreenElement: Element | null = null;
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => fullscreenElement,
    });
    const request = vi.fn(async () => {
      fullscreenElement = document.documentElement;
    });
    const exit = vi.fn(async () => {
      fullscreenElement = null;
    });
    Object.defineProperty(document.documentElement, "requestFullscreen", {
      configurable: true,
      value: request,
    });
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: exit,
    });
    const remove = vi.spyOn(document, "removeEventListener");
    const container = mountTools();
    container.querySelector<HTMLButtonElement>('[aria-label="全屏"]')!.click();
    await vi.waitFor(() =>
      expect(container.querySelector('[aria-label="退出全屏"]')).not.toBeNull(),
    );
    expect(request).toHaveBeenCalledOnce();
    container
      .querySelector<HTMLButtonElement>('[aria-label="退出全屏"]')!
      .click();
    await vi.waitFor(() => expect(exit).toHaveBeenCalledOnce());
    await nextTick();
    expect(container.querySelector('[aria-label="全屏"]')).not.toBeNull();
    fullscreenElement = document.documentElement;
    document.dispatchEvent(new Event("fullscreenchange"));
    await nextTick();
    expect(container.querySelector('[aria-label="退出全屏"]')).not.toBeNull();
    fullscreenElement = null;
    document.dispatchEvent(new Event("fullscreenchange"));
    await nextTick();
    expect(container.querySelector('[aria-label="全屏"]')).not.toBeNull();
    unmounts.pop()!();
    expect(remove).toHaveBeenCalledWith(
      "fullscreenchange",
      expect.any(Function),
    );
  });

  it("全屏被浏览器拒绝时反馈并允许重试", async () => {
    const warning = vi.spyOn(message, "warning");
    const request = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(document.documentElement, "requestFullscreen", {
      configurable: true,
      value: request,
    });
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: vi.fn(),
    });
    const container = mountTools();
    container.querySelector<HTMLButtonElement>('[aria-label="全屏"]')!.click();
    await vi.waitFor(() =>
      expect(warning).toHaveBeenCalledWith("无法切换全屏，请重试"),
    );
    await nextTick();
    expect(
      container.querySelector<HTMLButtonElement>('[aria-label="全屏"]')!
        .disabled,
    ).toBe(false);
  });
});
