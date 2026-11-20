import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import AnnotationResultPanel from "./AnnotationResultPanel.vue";
import { createImageAnnotationTestResults } from "@/test/image-annotation-fixtures";

const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach((stop) => stop());
  document.body.replaceChildren();
});

/** 使用真实功能面板，验证停靠切换而非模板结构。 */
function mountPanels() {
  const canvas = document.createElement("section");
  canvas.style.position = "relative";
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 900, 600);
  const container = document.createElement("div");
  document.body.append(canvas, container);
  const panel = ref<InstanceType<typeof AnnotationResultPanel>>();
  const results = createImageAnnotationTestResults();
  const selectedResultId = ref<string>();
  const onSelect = vi.fn((id: string) => {
    selectedResultId.value = id;
    const result = results.find((item) => item.id === id);
    if (result) void panel.value?.focusResult(result);
  });
  const onPanelOpenChange = vi.fn();
  const app = createApp(() =>
    h(AnnotationResultPanel, {
      ref: panel,
      results,
      selectedResultId: selectedResultId.value,
      showValidation: true,
      dockable: true,
      canvasElement: canvas,
      onSelect,
      onPanelOpenChange,
    }),
  );
  app.use(i18n).use(Antd).mount(container);
  cleanups.push(() => app.unmount());
  return {
    canvas,
    container,
    onSelect,
    onPanelOpenChange,
    panel,
    results,
    selectedResultId,
  };
}

/** 从真实浮层菜单选择形态，等待菜单关闭后再继续操作面板。 */
async function changeMode(
  region: HTMLElement,
  mode: "不固定" | "固定" | "悬窗",
) {
  const target = { 不固定: "unfixed", 固定: "fixed", 悬窗: "floating" }[mode];
  if (region.dataset.panelMode === target) return;
  region
    .querySelector<HTMLButtonElement>(".annotation-panel-mode-button")!
    .click();
  const optionLabel = mode === "不固定" ? "常规" : mode;
  await vi.waitFor(() =>
    expect(document.querySelector('[role="menu"]')).not.toBeNull(),
  );
  const option = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
  ].find((item) => item.textContent?.trim() === optionLabel)!;
  option.click();
  await vi.waitFor(() => {
    expect(region.dataset.panelMode).toBe(target);
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });
}

describe("2D功能面板三态交互", () => {
  it.each([
    ["标注对象", "固定"],
    ["对象属性", "固定"],
    ["审核批注", "固定"],
    ["异常校验", "固定"],
    ["标注对象", "悬窗"],
    ["对象属性", "悬窗"],
    ["审核批注", "悬窗"],
    ["异常校验", "悬窗"],
  ] as const)(
    "%s从%s选择常规立即显示且高亮入口，无需再次点击页签",
    async (name, mode) => {
      const { container } = mountPanels();
      const tab = (title: string) =>
        container.querySelector<HTMLButtonElement>(
          `[role="tab"][aria-label="${title}"]`,
        )!;
      if (name !== "标注对象") {
        tab(name).click();
        await nextTick();
      }
      const pane = () =>
        document.querySelector<HTMLElement>(
          `[role="region"][aria-label="${name}"]`,
        )!;
      await changeMode(pane(), mode);
      const other = name === "标注对象" ? "审核批注" : "标注对象";
      tab(other).click();
      await nextTick();
      expect(tab(other).getAttribute("aria-selected")).toBe("true");
      await changeMode(pane(), "不固定");
      expect(tab(name).getAttribute("aria-selected")).toBe("true");
      expect(tab(other).getAttribute("aria-selected")).toBe("false");
      expect(container.contains(pane())).toBe(true);
      expect(pane().closest(".arp-panel-stack")).not.toBeNull();
      expect(
        document.querySelectorAll(`[role="region"][aria-label="${name}"]`),
      ).toHaveLength(1);
    },
  );

  it("拖动12px分隔条只转移相邻区域高度，实际面板应用高度且总高度不变", async () => {
    const { container } = mountPanels();
    const stack = container.querySelector<HTMLElement>(".arp-panel-stack")!;
    Object.defineProperty(stack, "clientHeight", { get: () => 924 });
    const region = (name: string) =>
      container.querySelector<HTMLElement>(
        `[role="region"][aria-label="${name}"]`,
      )!;
    await changeMode(region("标注对象"), "固定");
    container
      .querySelector<HTMLButtonElement>('[role="tab"][aria-label="异常校验"]')!
      .click();
    await nextTick();
    await changeMode(region("异常校验"), "固定");
    const sizes = () =>
      ["审核批注", "标注对象", "异常校验"].map((name) =>
        Number.parseFloat(region(name).style.height),
      );
    const before = sizes();
    expect(before.every((size) => size >= 200)).toBe(true);
    expect(before.reduce((sum, size) => sum + size, 24)).toBeCloseTo(924);
    // 菜单交互让布局充分完成分配；拖动量应按相邻区域200px下限夹紧。
    const transfer = Math.min(50, before[1]! - 200);
    const separators = container.querySelectorAll<HTMLElement>(
      '[role="separator"][aria-orientation="horizontal"]',
    );
    expect(separators).toHaveLength(2);
    const pointer = (target: EventTarget, type: string, y: number) => {
      const event = new MouseEvent(type, {
        button: 0,
        clientY: y,
        cancelable: true,
        bubbles: true,
      });
      Object.defineProperty(event, "pointerId", { value: 1 });
      target.dispatchEvent(event);
    };
    pointer(separators[0]!, "pointerdown", 300);
    pointer(window, "pointermove", 350);
    await nextTick();
    const after = sizes();
    expect(after[0]).toBeCloseTo(before[0]! + transfer);
    expect(after[1]).toBeCloseTo(before[1]! - transfer);
    expect(after[2]).toBe(before[2]);
    expect(after.reduce((sum, size) => sum + size, 24)).toBeCloseTo(924);
    pointer(window, "pointerup", 350);
    pointer(window, "pointermove", 500);
    await nextTick();
    expect(sizes()).toEqual(after);
    separators[1]!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", cancelable: true }),
    );
    await nextTick();
    expect(sizes()[0]).toBe(after[0]);
    expect(sizes()[1]).toBeCloseTo(after[1]! + 10);
    expect(sizes()[2]).toBeCloseTo(after[2]! - 10);
  });

  it("对象属性支持入口和三态，创建打开、普通选择不打开，固定后跟随对象且B入口可关闭", async () => {
    const { container, canvas, panel, results, selectedResultId } =
      mountPanels();
    const tab = () =>
      container.querySelector<HTMLButtonElement>(
        '[role="tab"][aria-label="对象属性"]',
      );
    const region = () =>
      document.querySelector<HTMLElement>(
        '[role="region"][aria-label="对象属性"]',
      );
    expect(tab()!.disabled).toBe(false);
    panel.value!.toggleObjectDetail();
    expect(region()).toBeNull();
    tab()!.click();
    await nextTick();
    expect(region()!.textContent).toContain("请选择一个对象");
    expect(region()!.dataset.panelMode).toBe("floating");
    expect(canvas.contains(region())).toBe(true);
    expect(tab()).toBeNull();
    expect(selectedResultId.value).toBeUndefined();
    region()!
      .querySelector<HTMLButtonElement>('[aria-label="关闭对象属性"]')!
      .click();
    await nextTick();
    expect(region()).toBeNull();
    selectedResultId.value = results[0]!.id;
    await nextTick();
    expect(tab()!.disabled).toBe(false);
    expect(region()).toBeNull();
    await panel.value!.focusResult(results[0]!, {
      openDetail: true,
      preserveTab: true,
    });
    expect(region()).not.toBeNull();
    await changeMode(region()!, "固定");
    expect(tab()).toBeNull();
    container
      .querySelector<HTMLButtonElement>('[role="tab"][aria-label="审核批注"]')!
      .click();
    await nextTick();
    expect(region()).not.toBeNull();
    selectedResultId.value = results[1]!.id;
    await nextTick();
    expect(
      region()!.querySelector<HTMLInputElement>('[aria-label="对象名称"]')!
        .value,
    ).toBe(results[1]!.labelName ?? `${results[1]!.label}${results[1]!.order}`);
    selectedResultId.value = undefined;
    await nextTick();
    expect(region()!.textContent).toContain("请选择一个对象");
    selectedResultId.value = results[1]!.id;
    await nextTick();
    await changeMode(region()!, "悬窗");
    expect(
      canvas.querySelector('[role="region"][aria-label="对象属性"]'),
    ).not.toBeNull();
    expect(tab()).toBeNull();
    panel.value!.toggleObjectDetail();
    await nextTick();
    expect(region()).toBeNull();
    expect(selectedResultId.value).toBe(results[1]!.id);
    tab()!.click();
    await nextTick();
    expect(region()).not.toBeNull();
    expect(region()!.dataset.panelMode).toBe("floating");
    await changeMode(region()!, "不固定");
    expect(
      container.querySelector('[role="region"][aria-label="对象属性"]'),
    ).not.toBeNull();
    expect(canvas.querySelector('[role="region"]')).toBeNull();
  });

  it("列表编辑在父级同步选择后仍打开属性面板，属性关闭不取消选择", async () => {
    const { container, canvas, selectedResultId, results } = mountPanels();
    container.querySelector<HTMLButtonElement>(".arp-result-edit")!.click();
    await nextTick();
    const property = canvas.querySelector<HTMLElement>(
      '[role="region"][aria-label="对象属性"]',
    );
    expect(property).not.toBeNull();
    expect(property!.dataset.panelMode).toBe("floating");
    expect(selectedResultId.value).toBe(results[0]!.id);
    property!
      .querySelector<HTMLButtonElement>('[aria-label="关闭对象属性"]')!
      .click();
    await nextTick();
    expect(
      canvas.querySelector('[role="region"][aria-label="对象属性"]'),
    ).toBeNull();
    expect(selectedResultId.value).toBe(results[0]!.id);
  });

  it("固定区保留对象列表，非固定区可切换、独立搜索，关闭固定恢复按钮", async () => {
    const { container, onSelect } = mountPanels();
    const region = (name: string) =>
      container.querySelector<HTMLElement>(
        `[role="region"][aria-label="${name}"]`,
      )!;
    const tab = (name: string) =>
      container.querySelector<HTMLButtonElement>(
        `[role="tab"][aria-label="${name}"]`,
      );
    await changeMode(region("标注对象"), "固定");
    expect(tab("标注对象")).toBeNull();
    expect(region("标注对象").querySelector("[data-result-id]")).not.toBeNull();
    tab("异常校验")!.click();
    await nextTick();
    expect(region("异常校验")).not.toBeNull();
    expect(region("标注对象")).not.toBeNull();
    const input = region("标注对象").querySelector("input")!;
    input.value = "车辆";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    tab("审核批注")!.click();
    await nextTick();
    expect(
      region("标注对象").querySelector<HTMLInputElement>("input")!.value,
    ).toBe("车辆");
    expect(
      region("审核批注").querySelector<HTMLInputElement>("input")!.value,
    ).toBe("");
    region("标注对象")
      .querySelector<HTMLButtonElement>('[aria-label="关闭标注对象面板"]')!
      .click();
    await nextTick();
    expect(tab("标注对象")).not.toBeNull();
    expect(region("标注对象")).toBeNull();
    expect(region("审核批注")).not.toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
    tab("标注对象")!.click();
    await nextTick();
    expect(region("标注对象").dataset.panelMode).toBe("fixed");
    expect(tab("标注对象")).toBeNull();
    expect(tab("审核批注")!.getAttribute("aria-selected")).toBe("true");
    region("审核批注")
      .querySelector<HTMLButtonElement>('[aria-label="关闭审核批注面板"]')!
      .click();
    await nextTick();
    expect(region("标注对象")).not.toBeNull();
    expect(
      container.querySelector('[role="tab"][aria-selected="true"]'),
    ).toBeNull();
  });

  it("悬窗可独立保留和恢复停靠，关闭后不残留窗口或重复对象", async () => {
    const { container, canvas, onPanelOpenChange } = mountPanels();
    const region = () =>
      canvas.querySelector<HTMLElement>(
        '[role="region"][aria-label="标注对象"]',
      )!;
    const docked = container.querySelector<HTMLElement>(
      '[role="region"][aria-label="标注对象"]',
    )!;
    await changeMode(docked, "悬窗");
    expect(region()).not.toBeNull();
    container
      .querySelector<HTMLButtonElement>('[aria-label="关闭审核批注面板"]')!
      .click();
    await nextTick();
    expect(onPanelOpenChange).toHaveBeenLastCalledWith(false);
    expect(
      container.querySelector('[role="tab"][aria-label="标注对象"]'),
    ).toBeNull();
    expect(canvas.querySelectorAll("[data-result-id]")).toHaveLength(3);
    await changeMode(region(), "固定");
    expect(region()).toBeNull();
    expect(
      container.querySelector('[role="tab"][aria-label="标注对象"]'),
    ).toBeNull();
    expect(onPanelOpenChange).toHaveBeenLastCalledWith(true);
    const fixed = container.querySelector<HTMLElement>(
      '[role="region"][aria-label="标注对象"]',
    )!;
    await changeMode(fixed, "不固定");
    expect(
      container.querySelector('[role="tab"][aria-label="标注对象"]'),
    ).not.toBeNull();
    expect(canvas.querySelectorAll("[data-result-id]")).toHaveLength(0);
    expect(
      container.querySelectorAll('[role="region"][aria-label="标注对象"]'),
    ).toHaveLength(1);
  });

  it("菜单选择三态，当前项仅收起，悬窗关闭重开保留尺寸位置且不抢占常规区域", async () => {
    const { container, canvas } = mountPanels();
    const region = () =>
      document.querySelector<HTMLElement>(
        '[role="region"][aria-label="标注对象"]',
      )!;
    const modeButton = () =>
      region().querySelector<HTMLButtonElement>(
        ".annotation-panel-mode-button",
      )!;
    modeButton().click();
    await vi.waitFor(() =>
      expect(document.querySelectorAll('[role="menuitemradio"]')).toHaveLength(
        3,
      ),
    );
    const options = [
      ...document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
    ];
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "常规",
      "固定",
      "悬窗",
    ]);
    expect(region().dataset.panelMode).toBe("unfixed");
    expect(options[0]!.getAttribute("aria-checked")).toBe("true");
    options[0]!.click();
    await vi.waitFor(() =>
      expect(document.querySelector('[role="menu"]')).toBeNull(),
    );
    expect(region().dataset.panelMode).toBe("unfixed");
    await changeMode(region(), "固定");
    await changeMode(region(), "悬窗");
    expect(region().dataset.panelMode).toBe("floating");
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(
      container.querySelector('[role="tab"][aria-label="标注对象"]'),
    ).toBeNull();
    const pointer = (
      target: EventTarget,
      type: string,
      x: number,
      y: number,
    ) => {
      const event = new MouseEvent(type, {
        button: 0,
        clientX: x,
        clientY: y,
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(event, "pointerId", { value: 1 });
      target.dispatchEvent(event);
    };
    pointer(
      region().querySelector('[data-resize-edge="se"]')!,
      "pointerdown",
      900,
      600,
    );
    pointer(window, "pointermove", 800, 300);
    pointer(window, "pointerup", 800, 300);
    pointer(region().querySelector("header")!, "pointerdown", 700, 100);
    pointer(window, "pointermove", 400, 200);
    pointer(window, "pointerup", 400, 200);
    await nextTick();
    const originalStyle = region().getAttribute("style");
    expect(region().style.width).toBe("220px");
    expect(region().style.height).toBe("300px");
    region()
      .querySelector<HTMLButtonElement>('[aria-label="关闭标注对象面板"]')!
      .click();
    await nextTick();
    expect(region()).toBeNull();
    const tab = container.querySelector<HTMLButtonElement>(
      '[role="tab"][aria-label="标注对象"]',
    )!;
    expect(tab.getAttribute("aria-selected")).toBe("false");
    tab.click();
    await nextTick();
    expect(canvas.contains(region())).toBe(true);
    expect(region().getAttribute("style")).toBe(originalStyle);
    expect(
      container.querySelector(
        '[role="tab"][aria-label="审核批注"][aria-selected="true"]',
      ),
    ).not.toBeNull();
    await changeMode(region(), "不固定");
    expect(region().dataset.panelMode).toBe("unfixed");
    expect(
      container.querySelector(
        '[role="tab"][aria-label="标注对象"][aria-selected="true"]',
      ),
    ).not.toBeNull();
  });
});
