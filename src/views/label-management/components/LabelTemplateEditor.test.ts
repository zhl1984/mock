/* eslint-disable vue/one-component-per-file */
import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import LabelTemplateEditor from "./LabelTemplateEditor.vue";

let dispose = () => {};

function button(container: ParentNode, name: string): HTMLButtonElement {
  return [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.replace(/\s/g, "") === name.replace(/\s/g, ""),
  )!;
}

async function mountEditor(): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(LabelTemplateEditor, { templateId: "0001" });
  app.use(i18n).use(Antd);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  return container;
}

async function mountEditorWithEvents(events: {
  onClose?: () => void;
  onCopied?: (templateId: string) => void;
}): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(LabelTemplateEditor, {
    templateId: "0001",
    onClose: events.onClose,
    onCopied: events.onCopied,
  });
  app.use(i18n).use(Antd);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  return container;
}

beforeEach(() => {
  sessionStorage.clear();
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

describe("label template editor", () => {
  it("按机动车范例展示标签树和默认卡车编辑区", async () => {
    const container = await mountEditor();

    const header = container.querySelector(".label-editor-header")!;
    expect(
      header.querySelector(".label-editor-mode.label-editor-segmented"),
    ).not.toBeNull();
    expect(
      header.querySelector<HTMLInputElement>("[data-template-name]")?.value,
    ).toBe("机动车标签模版");
    expect(header.textContent).not.toContain("设置标签");
    expect(header.textContent).not.toContain("重命名");
    expect(header.textContent).not.toContain("创建副本");
    expect(header.textContent).not.toContain("取消");
    expect(header.textContent).not.toContain("保存");

    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(4);
    expect(container.querySelectorAll("[data-global-label-row]")).toHaveLength(
      1,
    );
    expect(
      container.querySelector(".label-editor-sidebar")?.textContent,
    ).toContain("小轿车car");
    expect(
      container.querySelector(".label-editor-sidebar")?.textContent,
    ).toContain("卡车truck");
    expect(
      container
        .querySelector(".label-editor-sidebar")
        ?.textContent?.replace(/\s/g, ""),
    ).toContain("是否是车头headstock单选");
    expect(
      [
        ...container.querySelectorAll<HTMLInputElement>(
          '.label-editor-basic-grid input:not([type="color"]):not([type="file"])',
        ),
      ].map((input) => input.value),
    ).toEqual(expect.arrayContaining(["卡车", "truck"]));
    expect(
      container.querySelector(".label-editor-detail")?.textContent,
    ).toContain("矩形框");
    expect(
      container.querySelectorAll(".label-editor-basic-grid > label"),
    ).toHaveLength(4);
    expect(
      container.querySelector(".label-editor-basic-name-input"),
    ).not.toBeNull();
    expect(
      container.querySelector(".label-editor-basic-grid--aligned"),
    ).not.toBeNull();
    container
      .querySelector<HTMLButtonElement>(".label-editor-attribute-add")
      ?.click();
    await nextTick();
    expect(
      container.querySelector(".label-editor-attribute-display-name"),
    ).not.toBeNull();
    expect(
      container.querySelector(".label-editor-attribute-export-name"),
    ).not.toBeNull();
    expect(
      container.querySelector(".label-editor-basic-grid")?.textContent,
    ).not.toContain("标签示例图");
    expect(
      container.querySelectorAll(".label-editor-attribute-add"),
    ).toHaveLength(1);
    expect(container.textContent).not.toContain("关键点属性信息");
    expect(
      container.querySelector("[data-attribute-target='keypointAttributes']"),
    ).toBeNull();
    expect(
      container.querySelector(".label-editor-basic-grid--stacked"),
    ).toBeNull();
    expect(
      container.querySelector(".label-editor-constraints--stacked"),
    ).toBeNull();
    expect(
      container.querySelector(".label-editor-basic-grid--compact"),
    ).toBeNull();
    expect(
      container.querySelector(".label-editor-constraints--compact"),
    ).toBeNull();
    expect(
      container.querySelector(".label-editor-attribute-add--compact"),
    ).toBeNull();
    expect(
      [
        ...container.querySelectorAll<HTMLButtonElement>(
          "[data-editor-footer] button",
        ),
      ].map((item) => item.textContent?.trim()),
    ).toEqual(["取消", "保存"]);
    expect(container.querySelector(".drag-handle")).toBeNull();
    expect(
      container.querySelector(
        ".label-editor-constraint-tabs.label-editor-segmented",
      ),
    ).not.toBeNull();
  });

  it("支持匹配模型标签开关、展开收起、单选映射和单项删除", async () => {
    const container = await mountEditor();
    const section = container.querySelector(".label-editor-model-matching")!;
    const toggle = section.querySelector<HTMLButtonElement>(
      "[data-model-matching-switch]",
    )!;

    expect(section.textContent).toContain("匹配模型标签");
    expect(section.textContent).toContain("对模型预标注提供标签对应关系");
    expect(section.textContent).toContain("平台标签");
    expect(section.textContent).toContain("模型对应标签");
    expect(section.textContent).toContain("→");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(section.querySelector("[data-model-matching-body]")).toBeNull();

    toggle.click();
    await nextTick();

    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(section.querySelectorAll("[data-model-matching-row]")).toHaveLength(
      4,
    );
    expect(
      section.querySelectorAll(".label-editor-model-matching-select"),
    ).toHaveLength(4);
    expect(
      section.querySelectorAll('[aria-label="请选择模型对应标签"]'),
    ).toHaveLength(4);
    expect(
      section.querySelectorAll(
        ".label-editor-model-matching-select .ant-select-selection-placeholder",
      ),
    ).toHaveLength(4);
    expect(section.querySelectorAll("[data-model-matching-copy]")).toHaveLength(
      0,
    );
    expect(
      container.querySelectorAll(".label-editor-sidebar .ant-btn-danger"),
    ).toHaveLength(0);

    section
      .querySelector<HTMLButtonElement>("[data-model-matching-toggle]")
      ?.click();
    await nextTick();
    expect(section.querySelector("[data-model-matching-body]")).toBeNull();

    section
      .querySelector<HTMLButtonElement>("[data-model-matching-toggle]")
      ?.click();
    await nextTick();
    section
      .querySelector<HTMLButtonElement>('[data-model-matching-delete="car"]')
      ?.click();
    await nextTick();
    expect(section.querySelectorAll("[data-model-matching-row]")).toHaveLength(
      3,
    );
  });

  it("按标注工具切换高级选项字段并移除 Mask", async () => {
    const container = await mountEditor();
    const openToolOptions = async () => {
      container
        .querySelector<HTMLElement>(
          ".label-editor-basic-grid .ant-select-selector",
        )
        ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      await nextTick();
    };
    const chooseTool = async (name: string) => {
      await openToolOptions();
      const option = [
        ...document.body.querySelectorAll<HTMLElement>(
          ".ant-select-item-option",
        ),
      ].find((item) => item.textContent?.trim() === name);
      option?.click();
      await nextTick();
    };

    await openToolOptions();
    expect(
      [
        ...document.body.querySelectorAll(".ant-select-item-option-content"),
      ].map((item) => item.textContent?.trim()),
    ).not.toContain("Mask");
    document.body
      .querySelector<HTMLElement>('.ant-select-item-option[title="立体框"]')
      ?.click();
    await nextTick();
    expect(container.querySelector(".label-editor-constraints")).toBeNull();

    await chooseTool("矩形框");
    expect(container.textContent).toContain("长度");
    expect(container.textContent).toContain("宽度");
    expect(container.textContent).toContain("面积");

    await chooseTool("多边形");
    expect(container.textContent).toContain("点数");
    expect(container.textContent).not.toContain("长度范围");

    await chooseTool("线段");
    expect(container.textContent).toContain("长度");
    expect(container.textContent).toContain("点数");
    expect(container.textContent).not.toContain("面积");

    await chooseTool("骨骼点");
    expect(container.textContent).toContain("点数");
    expect(container.textContent).not.toContain("长度");

    await chooseTool("点");
    expect(container.querySelector(".label-editor-constraints")).toBeNull();
  });

  it("支持新增、复制和删除标签并按当前顺序排列", async () => {
    const container = await mountEditor();

    button(
      container.querySelector('[data-editor-section="labels"]')!,
      "新增标签",
    ).click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(4);
    const newRow = container.querySelector('[data-new-label="label"]')!;
    const inputs = newRow.querySelectorAll<HTMLInputElement>(
      'input:not([type="color"])',
    );
    inputs[0]!.value = "新标签";
    inputs[0]!.dispatchEvent(new Event("input", { bubbles: true }));
    inputs[1]!.value = "new_label";
    inputs[1]!.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    button(newRow, "添加").click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(5);
    expect(container.textContent).toContain("新标签");

    container
      .querySelector<HTMLButtonElement>('[data-copy-label="truck"]')
      ?.click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(6);

    container
      .querySelector<HTMLButtonElement>('[data-delete-label="truck-copy"]')
      ?.click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(5);
  });

  it("支持属性新增同级、子级并展开收起", async () => {
    const container = await mountEditor();
    const attributeAddButtons = container.querySelectorAll<HTMLButtonElement>(
      ".label-editor-attribute-add",
    );

    attributeAddButtons[0]!.click();
    await nextTick();
    const attributeRows = () =>
      container.querySelectorAll(
        "[data-attribute-target='attributes'][data-attribute-row]",
      );
    const attributeOptions = () =>
      container.querySelectorAll(
        "[data-attribute-target='attributes'][data-attribute-option]",
      );
    expect(attributeRows()).toHaveLength(1);

    const attributeRoot = attributeRows()[0]!;
    attributeRoot
      .querySelector<HTMLButtonElement>("[data-add-child-attribute]")
      ?.click();
    await nextTick();
    expect(attributeRows()).toHaveLength(1);
    expect(attributeOptions()).toHaveLength(1);

    attributeRows()[0]
      ?.querySelector<HTMLButtonElement>("[data-toggle-attribute]")
      ?.click();
    await nextTick();
    expect(attributeRows()).toHaveLength(1);
    expect(attributeOptions()).toHaveLength(0);
    attributeRows()[0]
      ?.querySelector<HTMLButtonElement>("[data-toggle-attribute]")
      ?.click();
    await nextTick();
    expect(attributeOptions()).toHaveLength(1);

    attributeRows()[0]
      ?.querySelector<HTMLButtonElement>("[data-add-sibling-attribute]")
      ?.click();
    await nextTick();
    expect(attributeRows()).toHaveLength(2);

    expect(
      container.querySelectorAll(
        "[data-attribute-target='keypointAttributes']",
      ),
    ).toHaveLength(0);
  });

  it("全局标签属性支持同级、子级和布尔默认选择", async () => {
    const container = await mountEditor();
    container
      .querySelector<HTMLButtonElement>('[data-global-label-row="headstock"]')
      ?.click();
    await nextTick();

    const rows = () =>
      container.querySelectorAll(
        "[data-attribute-target='attributes'][data-attribute-row]",
      );
    const options = () =>
      container.querySelectorAll<HTMLElement>(
        "[data-attribute-target='attributes'][data-attribute-option]",
      );
    expect(rows()).toHaveLength(1);
    expect(
      [...options()].map((item) =>
        [...item.querySelectorAll<HTMLInputElement>('input[type="text"]')].map(
          (input) => input.value,
        ),
      ),
    ).toEqual([
      ["是", "yes"],
      ["否", "no"],
    ]);
    expect(
      options()[0]?.querySelector<HTMLInputElement>('input[type="radio"]')
        ?.checked,
    ).toBe(true);

    rows()[0]
      ?.querySelector<HTMLButtonElement>("[data-add-sibling-attribute]")
      ?.click();
    await nextTick();
    expect(rows()).toHaveLength(2);

    rows()[0]
      ?.querySelector<HTMLButtonElement>("[data-add-child-attribute]")
      ?.click();
    await nextTick();
    expect(options()).toHaveLength(3);

    options()[1]
      ?.querySelector<HTMLInputElement>('input[type="radio"]')
      ?.click();
    await nextTick();
    expect(
      options()[1]?.querySelector<HTMLInputElement>('input[type="radio"]')
        ?.checked,
    ).toBe(true);
    expect(
      options()[0]?.querySelector<HTMLInputElement>('input[type="radio"]')
        ?.checked,
    ).toBe(false);
  });

  it("支持标签和全局标签分组展开收起", async () => {
    const container = await mountEditor();
    const labelsSection = container.querySelector<HTMLElement>(
      '[data-editor-section="labels"]',
    )!;
    const globalSection = container.querySelector<HTMLElement>(
      '[data-editor-section="global"]',
    )!;

    labelsSection
      .querySelector<HTMLButtonElement>("[data-section-toggle]")
      ?.click();
    await nextTick();
    expect(labelsSection.querySelectorAll("[data-label-row]")).toHaveLength(0);
    labelsSection
      .querySelector<HTMLButtonElement>("[data-section-toggle]")
      ?.click();
    await nextTick();
    expect(labelsSection.querySelectorAll("[data-label-row]")).toHaveLength(4);

    globalSection
      .querySelector<HTMLButtonElement>("[data-section-toggle]")
      ?.click();
    await nextTick();
    expect(
      globalSection.querySelectorAll("[data-global-label-row]"),
    ).toHaveLength(0);
    globalSection
      .querySelector<HTMLButtonElement>("[data-section-toggle]")
      ?.click();
    await nextTick();
    expect(
      globalSection.querySelectorAll("[data-global-label-row]"),
    ).toHaveLength(1);
  });

  it("切换 JSON 模式、全局标签和高级约束", async () => {
    const container = await mountEditor();

    button(container, "JSON模式").click();
    await nextTick();
    expect(container.querySelector(".label-editor-json")).not.toBeNull();
    expect(
      container.querySelector<HTMLTextAreaElement>(".label-editor-json")?.value,
    ).toContain('"机动车标签模版"');

    button(container, "编辑模式").click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-global-label-row="headstock"]')
      ?.click();
    await nextTick();
    expect(
      container.querySelector(".label-editor-detail")?.textContent,
    ).toContain("对整个资源进行分类与更详细的属性描述");
    expect(
      container.querySelector(".label-editor-detail")?.textContent,
    ).not.toContain("标注工具");

    container
      .querySelector<HTMLButtonElement>('[data-label-row="truck"]')
      ?.click();
    await nextTick();
    button(container, "标准约束").click();
    await nextTick();
    expect(
      container.querySelectorAll(".label-editor-constraint-field--standard"),
    ).toHaveLength(3);
    expect(
      container.querySelector(".label-editor-constraints--aligned"),
    ).not.toBeNull();
    expect(
      container.querySelector(".label-editor-constraints")?.textContent,
    ).toContain("长度");
    expect(
      container.querySelector(".label-editor-constraints")?.textContent,
    ).not.toContain("最小值");
    button(container, "范围约束").click();
    await nextTick();
    expect(
      container.querySelectorAll(".label-editor-constraint-field--range"),
    ).toHaveLength(3);
    expect(
      container.querySelector(".label-editor-constraints--aligned"),
    ).not.toBeNull();
    expect(
      container.querySelectorAll(
        '.label-editor-constraints input[placeholder="最小值"]',
      ),
    ).toHaveLength(3);
  });

  it("支持直接修改模版名称、底部保存和取消", async () => {
    const close = vi.fn();
    const container = await mountEditorWithEvents({ onClose: close });
    const nameInput = container.querySelector<HTMLInputElement>(
      "[data-template-name]",
    )!;
    nameInput.value = "机动车训练模版";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();

    button(container.querySelector("[data-editor-footer]")!, "保存").click();
    await nextTick();
    expect(close).toHaveBeenCalled();
    expect(sessionStorage.getItem("label-template-editor:0001")).toContain(
      "机动车训练模版",
    );

    close.mockReset();
    button(container.querySelector("[data-editor-footer]")!, "取消").click();
    expect(close).toHaveBeenCalled();
  });
});
