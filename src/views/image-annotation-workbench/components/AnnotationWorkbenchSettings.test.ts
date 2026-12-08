import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AnnotationWorkbenchSettings from "./AnnotationWorkbenchSettings.vue";
import { createAnnotationDisplaySettings } from "../displaySettings";
import { i18n } from "@/locales";

const unmounts: Array<() => void> = [];
beforeEach(() => {
  // JSDOM 没有工作区布局观察器，控件事件仍由真实 Ant 组件处理。
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  unmounts.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

/** 真实受控设置浮层；父级回写模拟工作台共享给快捷键和画布的状态。 */
async function mountSettings(medical = false) {
  const state = reactive({
    light: true,
    qualityMode: false,
    timelineVisible: false,
    busy: false,
    displaySettings: createAnnotationDisplaySettings(),
    showLabels: true,
    showMeasurement: false,
  });
  const clearData = vi.fn();
  const container = document.createElement("div");
  const workspace = document.createElement("main");
  workspace.className = `annotation-workbench ${medical ? "medical-annotation-workbench" : "image-annotation-workbench"}`;
  const stage = document.createElement("section");
  stage.className = medical ? "maw-canvas-column" : "iaw-stage-column";
  stage.getBoundingClientRect = () => new DOMRect(72, 72, 1200, 600);
  const tools = document.createElement("aside");
  tools.className = "iaw-tools";
  tools.getBoundingClientRect = () => new DOMRect(12, 72, 48, 600);
  workspace.append(stage, tools);
  tools.append(container);
  document.body.append(workspace);
  const app = createApp({
    setup: () => () =>
      h(AnnotationWorkbenchSettings, {
        ...state,
        medical,
        onDisplaySettingsChange: (value) => {
          state.displaySettings = value;
        },
        onShowLabelsChange: (value) => {
          state.showLabels = value;
        },
        onShowMeasurementChange: (value) => {
          state.showMeasurement = value;
        },
        onClearData: clearData,
      }),
  });
  app.use(i18n).mount(container);
  unmounts.push(() => app.unmount());
  container.querySelector<HTMLButtonElement>("button")!.click();
  await vi.waitFor(() =>
    expect(document.querySelector(".aws-panel")).not.toBeNull(),
  );
  return {
    state,
    clearData,
    panel: document.querySelector<HTMLElement>(".aws-panel")!,
  };
}

describe("2D工作台显示设置", () => {
  it.each([false, true])(
    "2D/医疗%s均以对应画布左边和底边定位",
    async (medical) => {
      const { panel } = await mountSettings(medical);
      const overlay = document.querySelector<HTMLElement>(".aws-popover")!;
      expect(overlay.style.getPropertyValue("--wsp-left")).toBe("72px");
      expect(overlay.style.getPropertyValue("--wsp-bottom")).toBe(
        `${window.innerHeight - 672}px`,
      );
      expect(overlay.style.getPropertyValue("--wsp-arrow-width")).toBe("12px");
      expect(
        [...panel.querySelectorAll("h3")].map((heading) =>
          heading.textContent?.trim(),
        ),
      ).toEqual(
        medical
          ? ["结果", "其他", "测试用"]
          : ["图像", "结果", "其他", "测试用"],
      );
      expect(Boolean(panel.querySelector("#aws-smoothing"))).toBe(!medical);
      const testGroup = panel
        .querySelector("#aws-quality-mode")
        ?.closest("section");
      expect(testGroup?.querySelector("h3")?.textContent).toBe("测试用");
      expect(testGroup?.textContent).toContain("审核模式（测试用）");
      expect(testGroup?.textContent).toContain("清除数据（测试用）");
      expect(Boolean(testGroup?.querySelector("#aws-timeline"))).toBe(!medical);
      expect(
        [...panel.querySelectorAll("output")].map(
          (output) => output.textContent,
        ),
      ).toEqual(medical ? ["0.00", "1px"] : ["0", "0", "0.00", "1px"]);
    },
  );
  it("从设置浮层打开标签配置后，Esc 放弃草稿且不提前应用", async () => {
    const { state, panel } = await mountSettings();
    panel
      .querySelector<HTMLButtonElement>('[aria-label="显示标签设置"]')!
      .click();
    await nextTick();
    const field = [...document.querySelectorAll(".alds-properties label")].find(
      (label) => label.textContent?.trim() === "显示属性名",
    );
    field?.querySelector<HTMLInputElement>("input")?.click();
    await nextTick();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await nextTick();
    expect(state.displaySettings.labelFields).toBeUndefined();
    expect(state.displaySettings.showAttributeNames).toBe(false);
    await vi.waitFor(() => {
      const modal = document.querySelector<HTMLElement>(".alds-modal");
      expect(!modal || modal.style.display === "none").toBe(true);
    });
  });
  it("平滑、标签及测量开关回写父级，快捷键更新后开关同步回显", async () => {
    const { state, panel } = await mountSettings();
    expect(
      [...panel.querySelectorAll("output")].map((output) => output.textContent),
    ).toEqual(["0", "0", "0.00", "1px"]);
    panel.querySelector<HTMLButtonElement>("#aws-smoothing")!.click();
    panel.querySelector<HTMLButtonElement>("#aws-labels")!.click();
    panel.querySelector<HTMLButtonElement>("#aws-measurement")!.click();
    await nextTick();
    expect(state.displaySettings.onlySelected).toBe(false);
    panel.querySelector<HTMLButtonElement>("#aws-only-selected")!.click();
    await nextTick();
    expect(state.displaySettings.imageSmoothing).toBe(false);
    expect(state.showLabels).toBe(false);
    expect(state.showMeasurement).toBe(true);
    expect(state.displaySettings.onlySelected).toBe(true);
    expect(
      panel
        .querySelector("#aws-only-selected")
        ?.closest(".aws-section")
        ?.querySelector("h3")?.textContent,
    ).toBe("结果");
    // 模拟 M/Y 在画布上改变同一父级状态。
    state.showLabels = true;
    state.showMeasurement = false;
    state.displaySettings.onlySelected = false;
    await nextTick();
    expect(
      panel.querySelector("#aws-labels")?.getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      panel.querySelector("#aws-measurement")?.getAttribute("aria-checked"),
    ).toBe("false");
    expect(
      panel.querySelector("#aws-only-selected")?.getAttribute("aria-checked"),
    ).toBe("false");
  });
  it("审核和繁忙状态保留显示调节，仅禁用原有审核切换和清除操作", async () => {
    const { state, panel, clearData } = await mountSettings();
    state.qualityMode = true;
    state.busy = true;
    await nextTick();
    const clear = [...panel.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent === "清除数据（测试用）",
    )!;
    expect(clear.disabled).toBe(true);
    expect(
      panel.querySelector<HTMLButtonElement>("#aws-quality-mode")?.disabled,
    ).toBe(true);
    expect(
      panel.querySelector<HTMLButtonElement>("#aws-labels")?.disabled,
    ).toBe(false);
    clear.click();
    expect(clearData).not.toHaveBeenCalled();
    state.busy = false;
    await nextTick();
    clear.click();
    expect(clearData).toHaveBeenCalledOnce();
  });
});
