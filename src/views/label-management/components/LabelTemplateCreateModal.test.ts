/* eslint-disable vue/one-component-per-file */
import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import LabelTemplateCreateModal from "./LabelTemplateCreateModal.vue";

let dispose = () => {};

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});

afterEach(() => {
  dispose();
  document.body.innerHTML = "";
});

describe("label template create modal", () => {
  it("按名称、数据类型、描述的顺序展示参考页内容", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(LabelTemplateCreateModal, { open: true });
    app.use(i18n).use(Antd);
    app.mount(container);
    dispose = () => app.unmount();
    await nextTick();

    const modalText = document.body.textContent ?? "";
    const formText =
      document.body.querySelector(".label-template-create-content")
        ?.textContent ?? "";
    const nameIndex = formText.indexOf("标签模版名称");
    const typeIndex = formText.indexOf("数据类型");
    const descriptionIndex = formText.indexOf("描述");
    expect(nameIndex).toBeGreaterThan(-1);
    expect(typeIndex).toBeGreaterThan(nameIndex);
    expect(descriptionIndex).toBeGreaterThan(typeIndex);
    for (const category of [
      "图像",
      "点云",
      "文本",
      "大模型",
      "音视频",
      "数据采集",
    ]) {
      expect(modalText).toContain(category);
    }
    expect(modalText).toContain("2D图像");
    expect(modalText).toContain("具身智能");
    expect(modalText).not.toContain("2D图像v2");
    expect(modalText).not.toContain("2D图像连续帧V2");
    expect(modalText).toContain("视频识别追踪");
    expect(modalText).toContain("图片数据清洗");
    expect(modalText).toContain("合成孔径雷达(SAR)");

    const typePanel = document.body.querySelector(
      ".label-template-data-type-panel",
    );
    expect(typePanel).not.toBeNull();
    const firstCard = document.body.querySelector(
      '[data-template-type="image-2d"]',
    );
    expect(
      firstCard?.querySelector(".label-template-type-icon"),
    ).not.toBeNull();
    expect(
      firstCard?.querySelector(".label-template-type-label")?.textContent,
    ).toBe("2D图像");
    expect(
      firstCard?.querySelector(".label-template-type-description")?.textContent,
    ).toContain("支持图像分类、目标检测、语义分割与关键点标注");
    const firstTitle = firstCard?.querySelector(".label-template-type-title");
    expect(firstTitle).not.toBeNull();
    expect(
      firstTitle?.querySelector(".label-template-type-icon"),
    ).not.toBeNull();
    expect(
      firstTitle?.querySelector(".label-template-type-label"),
    ).not.toBeNull();
    expect(
      firstTitle?.querySelector(".label-template-type-description"),
    ).toBeNull();
    expect(
      document.body.querySelectorAll(".label-template-type-card"),
    ).toHaveLength(7);
    expect(
      document.body
        .querySelector(".label-template-type-grid")
        ?.classList.contains("is-fixed-height"),
    ).toBe(true);
    expect(
      document.body.querySelector('[data-template-type="image-2d-v2"]'),
    ).toBeNull();
    expect(
      document.body.querySelector(
        '[data-template-type="image-sequence-2d-v2"]',
      ),
    ).toBeNull();

    expect(
      document.body.querySelector<HTMLElement>(".ant-modal")?.style.width,
    ).toBe("800px");

    const sarLabel = document.body
      .querySelector('[data-template-type="sar"]')
      ?.querySelector(".label-template-type-label");
    expect(sarLabel?.textContent?.trim()).toBe("合成孔径雷达(SAR)");
    expect(sarLabel?.classList.contains("is-wrappable")).toBe(true);

    [...document.body.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
      .find((button) => button.textContent?.trim() === "文本")
      ?.click();
    await nextTick();
    expect(document.body.querySelector(".label-template-data-type-panel")).toBe(
      typePanel,
    );
    expect(
      document.body.querySelectorAll(".label-template-type-card"),
    ).toHaveLength(8);

    [...document.body.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
      .find((button) => button.textContent?.trim() === "大模型")
      ?.click();
    await nextTick();
    expect(document.body.querySelector(".label-template-data-type-panel")).toBe(
      typePanel,
    );
    expect(
      document.body.querySelectorAll(".label-template-type-card"),
    ).toHaveLength(2);
  });

  it("在图像分类选择具身智能并提交稳定类型值", async () => {
    const created = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(LabelTemplateCreateModal, {
      open: true,
      onCreated: created,
    });
    app.use(i18n).use(Antd);
    app.mount(container);
    dispose = () => app.unmount();
    await nextTick();
    const modal = document.body.querySelector(".ant-modal")!;
    expect(
      [...modal.querySelectorAll('[role="tab"]')].map((tab) =>
        tab.textContent?.trim(),
      ),
    ).toEqual(["图像", "点云", "文本", "大模型", "音视频", "数据采集"]);
    const input = modal.querySelector<HTMLInputElement>("input")!;
    input.value = "具身测试";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    modal
      .querySelector<HTMLButtonElement>('[data-template-type="embodied-ai"]')!
      .click();
    await nextTick();
    [...modal.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.replace(/\s/g, "") === "确认")!
      .click();
    await nextTick();
    expect(created).toHaveBeenCalledWith({
      name: "具身测试",
      category: "image",
      dataType: "embodied-ai",
      description: "",
    });
  });

  it("提交名称、具体数据类型和描述", async () => {
    const created = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(LabelTemplateCreateModal, {
      open: true,
      onCreated: created,
    });
    app.use(i18n).use(Antd);
    app.mount(container);
    dispose = () => app.unmount();
    await nextTick();

    const modal = document.body.querySelector(".ant-modal")!;
    const inputs = modal.querySelectorAll<HTMLInputElement>("input");
    inputs[0]!.value = "新建肺部模版";
    inputs[0]!.dispatchEvent(new Event("input", { bubbles: true }));
    modal
      .querySelector<HTMLButtonElement>('[data-template-type="image-2d"]')
      ?.click();
    const textarea = modal.querySelector<HTMLTextAreaElement>("textarea")!;
    textarea.value = "肺部图像标注描述";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    [...modal.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.replace(/\s/g, "") === "确认")
      ?.click();
    await nextTick();
    await Promise.resolve();

    expect(created).toHaveBeenCalledWith({
      name: "新建肺部模版",
      category: "image",
      dataType: "image-2d",
      description: "肺部图像标注描述",
    });
  });
});
