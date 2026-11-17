import { createApp, h, nextTick, ref } from "vue";
import Antd, { Modal } from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import SkeletonConfigEditor from "./SkeletonConfigEditor.vue";
import { emptySkeleton, appendSkeletonPoint } from "../skeleton-model";

let dispose = () => {};
afterEach(() => {
  dispose();
  Modal.destroyAll();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

/** 通过真实受控编辑器和下拉操作验收取消与确认，不替换组件内部状态。 */
function mountEditor() {
  const initial = appendSkeletonPoint(
    emptySkeleton(),
    { x: 100, y: 100 },
    "原点",
    "#1677ff",
  );
  const value = ref(initial);
  const updates = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    setup: () => () =>
      h(SkeletonConfigEditor, {
        modelValue: value.value,
        labelColor: "#ff6600",
        "onUpdate:modelValue": (next) => {
          value.value = next;
          updates(next);
        },
      }),
  });
  app.use(i18n).use(Antd).mount(host);
  dispose = () => {
    app.unmount();
    host.remove();
  };
  return { host, value, updates, initial };
}

/** 使用选项的实际点击事件，覆盖受控值回退及弹窗显示。 */
async function choosePreset(host: HTMLElement, name: string) {
  host
    .querySelector<HTMLElement>(".ske-preset .ant-select-selector")!
    .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await nextTick();
  const option = [
    ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
  ].find((item) => item.textContent?.trim() === name)!;
  expect(option).toBeDefined();
  option.click();
  await nextTick();
}

/** 等待Ant Design静态确认框挂载后再检查正文与操作。 */
async function confirmation() {
  return vi.waitFor(() => {
    const dialog = document.querySelector<HTMLElement>(".ant-modal-confirm")!;
    expect(dialog).not.toBeNull();
    return dialog;
  });
}

/** 以用户看到的文案找到按钮，兼容组件为中文按钮插入的字间空格。 */
function button(host: ParentNode, label: string) {
  return [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.replace(/\s/g, "") === label,
  )!;
}

describe("骨骼预设覆盖确认", () => {
  it("同步开关默认关闭，开启不改色，改色只同步同类，关闭恢复独立编辑", async () => {
    const { host, value } = mountEditor();
    await nextTick();
    button(host, "增加点").click();
    await nextTick();
    button(host, "增加边").click();
    await nextTick();
    button(host, "增加边").click();
    await nextTick();
    const pointSwitch = host.querySelector<HTMLButtonElement>(
      'button[aria-label="点同步颜色"]',
    )!;
    const edgeSwitch = host.querySelector<HTMLButtonElement>(
      'button[aria-label="边同步颜色"]',
    )!;
    expect(pointSwitch.getAttribute("aria-checked")).toBe("false");
    expect(edgeSwitch.getAttribute("aria-checked")).toBe("false");
    const initialColors = value.value.points.map((point) => point.color);
    pointSwitch.click();
    await nextTick();
    edgeSwitch.click();
    await nextTick();
    expect(value.value.points.map((point) => point.color)).toEqual(
      initialColors,
    );
    const pointColor = host.querySelector<HTMLInputElement>(
      '[data-skeleton-point-row] input[type="color"]',
    )!;
    pointColor.value = "#008800";
    pointColor.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(value.value.points.map((point) => point.color)).toEqual([
      "#008800",
      "#008800",
    ]);
    expect(value.value.edges.map((edge) => edge.color)).toEqual([
      "#000000",
      "#000000",
    ]);
    const edgeColor = host.querySelector<HTMLInputElement>(
      '[data-skeleton-edge-row] input[type="color"]',
    )!;
    edgeColor.value = "#aa1100";
    edgeColor.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(value.value.edges.map((edge) => edge.color)).toEqual([
      "#aa1100",
      "#aa1100",
    ]);
    pointSwitch.click();
    await nextTick();
    edgeSwitch.click();
    await nextTick();
    pointColor.value = "#0000ff";
    pointColor.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    edgeColor.value = "#ff00ff";
    edgeColor.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(value.value.points.map((point) => point.color)).toEqual([
      "#0000ff",
      "#008800",
    ]);
    expect(value.value.edges.map((edge) => edge.color)).toEqual([
      "#ff00ff",
      "#aa1100",
    ]);
  });
  it("加载预设保留颜色同步开关，之后编辑预设的点会同步颜色", async () => {
    const { host, value } = mountEditor();
    await nextTick();
    host
      .querySelector<HTMLButtonElement>('button[aria-label="点同步颜色"]')!
      .click();
    await nextTick();
    host
      .querySelector<HTMLButtonElement>('button[aria-label="边同步颜色"]')!
      .click();
    await nextTick();
    await choosePreset(host, "LSP 13 点");
    button(await confirmation(), "确认").click();
    await vi.waitFor(() => expect(value.value.points).toHaveLength(13));
    expect(value.value.syncPointColors).toBe(true);
    expect(value.value.syncEdgeColors).toBe(true);
    const color = host.querySelector<HTMLInputElement>(
      '[data-skeleton-point-row] input[type="color"]',
    )!;
    color.value = "#112233";
    color.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(value.value.points.every((point) => point.color === "#112233")).toBe(
      true,
    );
    expect(value.value.edges.every((edge) => edge.color === "#000000")).toBe(
      true,
    );
  });
  it("默认自定义、第二个工具叫边，取消不改变点、边或选项，确认加载完整预设", async () => {
    const { host, value, updates, initial } = mountEditor();
    await nextTick();
    expect(button(host, "边")).toBeDefined();
    for (const name of ["点", "边", "移动"])
      expect(button(host, name).getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelector(".ske-preset")?.textContent).toContain("自定义");
    await choosePreset(host, "LSP 13 点");
    const dialog = await confirmation();
    expect(dialog.textContent).toContain("加载预设");
    expect(dialog.textContent).toContain("确认加载预设骨骼点覆盖当前配置吗？");
    expect(updates).not.toHaveBeenCalled();
    expect(
      host.querySelector(".ske-preset .ant-select-selection-item")?.textContent,
    ).toBe("自定义");
    button(dialog, "取消").click();
    await vi.waitFor(() =>
      expect(document.querySelector(".ant-modal-confirm")).toBeNull(),
    );
    expect(value.value).toEqual(initial);
    await choosePreset(host, "LSP 13 点");
    button(await confirmation(), "确认").click();
    await vi.waitFor(() => expect(value.value.points).toHaveLength(13));
    expect(updates).toHaveBeenCalledTimes(1);
    expect(value.value.points[0]).toMatchObject({
      name: "右踝",
      color: "#ff6600",
    });
    expect(value.value.edges.length).toBeGreaterThan(0);
    for (const name of ["点", "边", "移动"])
      expect(button(host, name).getAttribute("aria-pressed")).toBe("false");
    expect(
      host.querySelector(".ske-preset .ant-select-selection-item")?.textContent,
    ).toBe("LSP 13 点");
    expect(host.querySelectorAll("[data-skeleton-point-row]")).toHaveLength(13);
    // 人工编辑配置后回到自定义，原来的预设可以再次加载。
    button(host, "增加点").click();
    await nextTick();
    expect(value.value.points).toHaveLength(14);
    expect(
      host.querySelector(".ske-preset .ant-select-selection-item")?.textContent,
    ).toBe("自定义");
  });
  it("切换预设只有确认才覆盖，自定义保留配置，卸载时关闭待确认弹窗", async () => {
    const { host, value, updates } = mountEditor();
    await nextTick();
    await choosePreset(host, "COCO 17 点");
    button(await confirmation(), "确认").click();
    await vi.waitFor(() => expect(value.value.points).toHaveLength(17));
    // 静态弹窗延迟卸载；下一次交互应在上一张确认框退场后进行。
    await vi.waitFor(() =>
      expect(document.querySelector(".ant-modal-confirm")).toBeNull(),
    );
    await choosePreset(host, "OpenPose 25 点");
    const dialog = await confirmation();
    expect(value.value.points).toHaveLength(17);
    button(dialog, "取消").click();
    await vi.waitFor(() =>
      expect(document.querySelector(".ant-modal-confirm")).toBeNull(),
    );
    expect(
      host.querySelector(".ske-preset .ant-select-selection-item")?.textContent,
    ).toBe("COCO 17 点");
    await choosePreset(host, "自定义");
    expect(value.value.points).toHaveLength(17);
    expect(updates).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".ant-modal-confirm")).toBeNull();
    await choosePreset(host, "MPII 16 点");
    await confirmation();
    dispose();
    dispose = () => {};
    await vi.waitFor(() =>
      expect(document.querySelector(".ant-modal-confirm")).toBeNull(),
    );
    expect(updates).toHaveBeenCalledTimes(1);
  });
});
