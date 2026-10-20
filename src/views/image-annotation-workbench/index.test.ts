import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import ImageAnnotationWorkbench from "./index.vue";
import { loadAnnotationFrame } from "@/api/image-annotation-workbench";

const mode = vi.hoisted(() => ({ name: "image-annotation-workbench" }));
vi.mock("@/api/image-annotation-workbench", () => ({
  loadAnnotationFrame: vi.fn(async (sampleId: string, frame: number) => ({
    sampleId,
    frame,
    sceneOffset: (frame - 1) * 0.6,
  })),
}));

vi.mock("vue-router", () => ({
  useRoute: () => ({ name: mode.name }),
  useRouter: () => ({ push: vi.fn() }),
}));

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
  mode.name = "image-annotation-workbench";
  vi.clearAllMocks();
});

describe("ImageAnnotationWorkbench", () => {
  it("关闭属性保留画布及时间轴对象，切帧不重开，重选后恢复属性", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ImageAnnotationWorkbench);
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".ac-result")).toHaveLength(3),
    );
    const target = container.querySelector<HTMLButtonElement>(".ac-result")!;
    target.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    await nextTick();
    expect(container.querySelector(".annotation-detail-panel")).not.toBeNull();
    const objectName =
      container.querySelector(".atl-object-label")?.textContent;
    const selectedId = container.querySelector<HTMLElement>(
      ".arp-result--selected",
    )!.dataset.resultId;
    container.querySelector<HTMLButtonElement>(".adp-close-button")!.click();
    await nextTick();
    expect(container.querySelector(".arp-detail-slot")).toBeNull();
    expect(container.querySelector(".ac-result--selected")).not.toBeNull();
    expect(
      container.querySelector<HTMLElement>(".arp-result--selected")?.dataset
        .resultId,
    ).toBe(selectedId);
    expect(container.querySelector(".atl-object-label")?.textContent).toBe(
      objectName,
    );
    container
      .querySelector<HTMLButtonElement>('.atl-frame[aria-label^="第 2 帧"]')!
      .click();
    await nextTick();
    expect(container.querySelector(".annotation-detail-panel")).toBeNull();
    expect(container.querySelector(".atl-object-label")?.textContent).toBe(
      objectName,
    );
    container
      .querySelector<HTMLButtonElement>(".arp-result--selected")!
      .click();
    await nextTick();
    expect(container.querySelector(".annotation-detail-panel")).not.toBeNull();
  });

  it("移动对象写入当前帧，单次撤回及恢复保留正确几何", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ImageAnnotationWorkbench);
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".ac-result")).toHaveLength(3),
    );
    container
      .querySelector<HTMLButtonElement>('[aria-label="移动工具"]')!
      .click();
    await nextTick();
    const viewport =
      container.querySelector<HTMLElement>(".ac-image-viewport")!;
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const target = container.querySelector<HTMLElement>(".ac-result")!;
    const left = Number.parseFloat(target.style.left);
    target.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        clientX: 40,
        clientY: 40,
      }),
    );
    await nextTick();
    const stage = container.querySelector(".ac-stage")!;
    stage.dispatchEvent(
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 45,
        clientY: 40,
      }),
    );
    stage.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, clientX: 45, clientY: 40 }),
    );
    await nextTick();
    expect(Number.parseFloat(target.style.left)).toBe(left + 5);
    container.querySelector<HTMLButtonElement>('[title="撤回"]')!.click();
    await nextTick();
    expect(Number.parseFloat(target.style.left)).toBe(left);
    container.querySelector<HTMLButtonElement>('[title="恢复"]')!.click();
    await nextTick();
    expect(Number.parseFloat(target.style.left)).toBe(left + 5);
  });

  it("整页首次挂载和切换样本均保留画布、结果面板及时间轴", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const errors = vi.fn();
    const app = createApp(ImageAnnotationWorkbench);
    app.config.errorHandler = errors;
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();

    expect(errors).not.toHaveBeenCalled();
    expect(container.querySelector(".annotation-canvas")).not.toBeNull();
    expect(container.querySelector(".annotation-result-panel")).not.toBeNull();
    expect(container.querySelectorAll(".atl-frame-cell")).toHaveLength(16);
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".ac-result")).toHaveLength(3),
    );
    expect(container.querySelectorAll('[data-loaded="true"]')).toHaveLength(1);

    const next = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.includes("下一样本"));
    next?.click();
    await nextTick();
    expect(errors).not.toHaveBeenCalled();
    expect(container.querySelector(".iaw-sample-name")?.textContent).toBe(
      "样本 2",
    );
    expect(container.querySelectorAll(".atl-frame-cell")).toHaveLength(16);
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".ac-result")).toHaveLength(3),
    );
    expect(loadAnnotationFrame).toHaveBeenLastCalledWith("sample-2", 1);
  });

  it("选中对象切帧后继续关联，插值结果真正出现在中间帧画布", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const errors = vi.fn();
    const app = createApp(ImageAnnotationWorkbench);
    app.config.errorHandler = errors;
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".ac-result")).toHaveLength(3),
    );
    container
      .querySelector<HTMLElement>(".ac-result")!
      .dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    await nextTick();
    const objectName =
      container.querySelector(".atl-object-label")!.textContent;
    container.querySelectorAll<HTMLButtonElement>(".atl-frame-cell")[2].click();
    await vi.waitFor(() => {
      expect(
        container.querySelector(".ac-stage")?.getAttribute("data-frame"),
      ).toBe("3");
      expect(
        container.querySelector(".ac-stage")?.getAttribute("aria-busy"),
      ).toBe("false");
      expect(container.querySelector(".ac-image-viewport")).not.toBeNull();
    });
    expect(container.querySelectorAll(".ac-result")).toHaveLength(0);
    expect(container.querySelector(".atl-object-label")!.textContent).toBe(
      objectName,
    );
    const viewport =
      container.querySelector<HTMLElement>(".ac-image-viewport")!;
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      toJSON: () => ({}),
    });
    const stage = container.querySelector<HTMLElement>(".ac-stage")!;
    Object.defineProperty(stage, "setPointerCapture", { value: vi.fn() });
    stage.dispatchEvent(
      new MouseEvent("pointerdown", {
        button: 0,
        clientX: 40,
        clientY: 30,
        bubbles: true,
      }),
    );
    stage.dispatchEvent(
      new MouseEvent("pointermove", {
        clientX: 60,
        clientY: 60,
        bubbles: true,
      }),
    );
    stage.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    await nextTick();
    expect(
      container.querySelectorAll(".atl-frame-cell--keyframe"),
    ).toHaveLength(2);
    container.querySelector<HTMLButtonElement>('[aria-label="插帧"]')!.click();
    await nextTick();
    expect(
      container.querySelectorAll(".atl-frame-cell--interpolated"),
    ).toHaveLength(1);
    container.querySelectorAll<HTMLButtonElement>(".atl-frame-cell")[1].click();
    await vi.waitFor(() => {
      expect(
        container.querySelector(".ac-stage")?.getAttribute("data-frame"),
      ).toBe("2");
      expect(
        container.querySelector(".ac-stage")?.getAttribute("aria-busy"),
      ).toBe("false");
      expect(container.querySelectorAll(".ac-result")).toHaveLength(1);
    });
    expect(container.querySelector<HTMLElement>(".ac-result")!.style.left).toBe(
      "31%",
    );
    const overlay = container.querySelector<HTMLInputElement>(
      'input[aria-label="叠帧"]',
    )!;
    overlay.click();
    await nextTick();
    expect(container.querySelectorAll(".ac-geometry-ghost")).toHaveLength(4);
    const path = container.querySelector(".ac-motion-path")!;
    expect(path.getAttribute("points")!.split(" ")).toHaveLength(3);
    expect(container.querySelectorAll(".ac-motion-path")).toHaveLength(1);
    expect(container.querySelectorAll(".ac-result")).toHaveLength(1);
    overlay.click();
    await nextTick();
    expect(container.querySelectorAll(".ac-geometry-ghost")).toHaveLength(0);
    expect(container.querySelectorAll(".ac-motion-path")).toHaveLength(0);
    overlay.click();
    await nextTick();
    // 首帧只有后一帧拖影，轨迹仍包含所有三帧，不随窗口缩短。
    container.querySelectorAll<HTMLButtonElement>(".atl-frame-cell")[0].click();
    await vi.waitFor(() => {
      expect(container.querySelector(".ac-image-viewport")).not.toBeNull();
      expect(container.querySelectorAll(".ac-geometry-ghost")).toHaveLength(1);
      expect(
        container.querySelector(".ac-motion-path")?.getAttribute("points"),
      ).toBe(path.getAttribute("points"));
    });
    // 当前帧无对象也不丢失全程轨迹，且不会外推不存在的相邻帧。
    container
      .querySelectorAll<HTMLButtonElement>(".atl-frame-cell")[15]
      .click();
    await vi.waitFor(() => {
      expect(container.querySelector(".ac-image-viewport")).not.toBeNull();
      expect(container.querySelectorAll(".ac-result")).toHaveLength(0);
      expect(container.querySelectorAll(".ac-geometry-ghost")).toHaveLength(0);
      expect(container.querySelectorAll(".ac-motion-path")).toHaveLength(1);
    });
    const nextSample = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.includes("下一样本"))!;
    nextSample.click();
    await vi.waitFor(() => {
      expect(container.querySelector(".ac-image-viewport")).not.toBeNull();
      expect(container.querySelectorAll(".ac-geometry-ghost")).toHaveLength(0);
      expect(container.querySelectorAll(".ac-motion-path")).toHaveLength(0);
      expect(
        container.querySelector<HTMLInputElement>('input[aria-label="叠帧"]')
          ?.checked,
      ).toBe(false);
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it("质检工作台允许加载和切帧，不提供插帧入口和绘制工具", async () => {
    mode.name = "image-annotation-quality";
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ImageAnnotationWorkbench);
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".ac-result")).toHaveLength(3),
    );
    container
      .querySelector<HTMLElement>(".ac-result")!
      .dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    await nextTick();
    expect(container.querySelector('[aria-label="插帧"]')).toBeNull();
    expect(container.querySelector('[aria-label="矩形工具"]')).toBeNull();
    container.querySelectorAll<HTMLButtonElement>(".atl-frame-cell")[3].click();
    await vi.waitFor(() =>
      expect(
        container.querySelector(".ac-stage")?.getAttribute("aria-busy"),
      ).toBe("false"),
    );
    expect(
      container.querySelector(".ac-stage")?.getAttribute("data-frame"),
    ).toBe("4");
  });
});
