/* eslint-disable vue/one-component-per-file */
import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import {
  getLabelTemplateEditorData,
  type LabelTemplateEditorData,
} from "../editor-model";
import { createLabelTemplateMock } from "../mock-data";
import LabelTemplateEditor from "./LabelTemplateEditor.vue";
import temporalExample from "../../../../mock/data/label-template-editor%3A0008.json";
import bevExample from "../../../../mock/data/label-template-editor%3A0011.json";

useMockFileStorage();

let dispose = () => {};

function button(container: ParentNode, name: string): HTMLButtonElement {
  return [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.replace(/\s/g, "") === name.replace(/\s/g, ""),
  )!;
}

/** 截获浏览器下载边界并读取实际文件内容，不替换编辑器导出逻辑。 */
async function exportDraft(container: HTMLElement): Promise<{
  data: LabelTemplateEditorData;
  filename: string;
}> {
  const createObjectURL = vi.fn<(blob: Blob) => string>(
    () => "blob:template-export",
  );
  const revokeObjectURL = vi.fn();
  const OriginalURL = URL;
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    },
  );
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  container
    .querySelector<HTMLButtonElement>('[aria-label="导出模板 JSON"]')!
    .click();
  expect(click).toHaveBeenCalledOnce();
  const link = click.mock.instances[0];
  expect(link.href).toBe("blob:template-export");
  const blob = createObjectURL.mock.calls[0][0];
  expect(blob.type).toBe("application/json");
  const text = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
  await vi.waitFor(
    () => expect(revokeObjectURL).toHaveBeenCalledWith("blob:template-export"),
    { timeout: 2000 },
  );
  click.mockRestore();
  vi.stubGlobal("URL", OriginalURL);
  return {
    data: JSON.parse(text) as LabelTemplateEditorData,
    filename: link.download,
  };
}

async function mountEditor(templateId = "0001"): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(LabelTemplateEditor, { templateId });
  app.use(i18n).use(Antd);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await vi.waitFor(() => {
    expect(
      container.querySelector("[data-template-name]") ||
        container.querySelector("[role=alert]"),
    ).toBeTruthy();
  });
  return container;
}

async function flushAsyncUi(): Promise<void> {
  await nextTick();
  await vi.waitFor(() =>
    expect(document.querySelector(".ant-switch-loading")).toBeNull(),
  );
  await nextTick();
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
  await vi.waitFor(() => {
    expect(
      container.querySelector("[data-template-name]") ||
        container.querySelector("[role=alert]"),
    ).toBeTruthy();
  });
  return container;
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("label template editor", () => {
  it("导出完整未保存草稿，保留当前类别且不提交或关闭", async () => {
    const initial = await getLabelTemplateEditorData("0001");
    initial.modelMatchingEnabled = true;
    initial.modelLabelMatches = [{ labelId: "car", modelLabel: "truck" }];
    await writeTestMockRecord("label-template-editor:0001", initial);
    const close = vi.fn();
    const container = await mountEditorWithEvents({ onClose: close });
    const name = container.querySelector<HTMLInputElement>(
      "[data-template-name]",
    )!;
    name.value = "导出测试";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')!
      .click();
    await nextTick();
    const globalName = container.querySelector<HTMLInputElement>(
      ".label-editor-basic-name-input",
    )!;
    globalName.value = "全局标签草稿";
    globalName.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const { data, filename } = await exportDraft(container);
    expect(filename).toBe("导出测试.json");
    expect(data.name).toBe("导出测试");
    expect(data.labels).toEqual(initial.labels);
    expect(data.globalLabels[0].displayName).toBe("全局标签草稿");
    expect(data.modelMatchingEnabled).toBe(true);
    expect(data.modelLabelMatches).toEqual([
      { labelId: "car", modelLabel: "truck" },
    ]);
    expect(
      container
        .querySelector('[data-label-group-tab="global"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(close).not.toHaveBeenCalled();
    expect(await readTestMockRecord("label-template-editor:0001")).toEqual(
      initial,
    );
  });

  it.each([
    ["", "label-template-0001.json"],
    ["试验/模板:*?", "试验_模板___.json"],
  ])("导出名称 %s 使用可下载文件名 %s", async (name, filename) => {
    const container = await mountEditor();
    const input = container.querySelector<HTMLInputElement>(
      "[data-template-name]",
    )!;
    input.value = name;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect((await exportDraft(container)).filename).toBe(filename);
  });

  it("损坏的本地草稿显示加载错误并禁止保存覆盖", async () => {
    localStorage.setItem("label-template-editor:0001", "{");
    const container = await mountEditor();
    expect(container.textContent).toContain("本地模拟数据加载失败");
    expect(button(container, "重新加载")).toBeDefined();
    expect(button(container, "确认")).toBeUndefined();
    expect(await readTestMockRecord("label-template-editor:0001")).toBe("{");
    expect(localStorage.getItem("label-template-editor:0001")).toBeNull();
  });
  it("调色板自定义颜色在标签切换和保存后独立回显", async () => {
    const container = await mountEditor();
    const input = container.querySelector<HTMLInputElement>(
      '.label-color-picker input[type="color"]',
    )!;
    input.value = "#3f60ab";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const firstSwatch = () =>
      container.querySelector<HTMLButtonElement>(
        '.label-color-picker [role="group"] button',
      )!;
    expect(firstSwatch().getAttribute("aria-label")).toBe("选择颜色 #3f60ab");
    expect(firstSwatch().getAttribute("aria-pressed")).toBe("true");
    container
      .querySelector<HTMLButtonElement>('[data-label-row="car"]')!
      .click();
    await nextTick();
    expect(firstSwatch().getAttribute("aria-label")).not.toBe(
      "选择颜色 #3f60ab",
    );
    container
      .querySelector<HTMLButtonElement>('[data-label-row="truck"]')!
      .click();
    await nextTick();
    expect(firstSwatch().getAttribute("aria-label")).toBe("选择颜色 #3f60ab");
    expect(firstSwatch().getAttribute("aria-pressed")).toBe("true");
    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await vi.waitFor(async () =>
      expect(
        await readTestMockRecord("label-template-editor:0001"),
      ).toBeTruthy(),
    );
    const saved = (await readTestMockRecord("label-template-editor:0001")) as {
      labels: Array<{ id: string; color: string }>;
    };
    expect(saved.labels.find((label) => label.id === "truck")?.color).toBe(
      "#3f60ab",
    );
  });

  it("颜色修改仅作用于当前标签，切换、导出和保存均保留", async () => {
    const container = await mountEditor();
    container
      .querySelector<HTMLButtonElement>('[aria-label="选择颜色 #c00000"]')!
      .click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-label-row="car"]')!
      .click();
    await nextTick();
    expect(
      container
        .querySelector('[aria-label="选择颜色 #3b82f6"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    container
      .querySelector<HTMLButtonElement>('[data-label-row="truck"]')!
      .click();
    await nextTick();
    expect(
      container
        .querySelector('[aria-label="选择颜色 #c00000"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    const { data } = await exportDraft(container);
    expect(data.labels.find((label) => label.id === "truck")?.color).toBe(
      "#c00000",
    );
    expect(data.labels.find((label) => label.id === "car")?.color).not.toBe(
      "#c00000",
    );
    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await vi.waitFor(async () =>
      expect(
        await readTestMockRecord("label-template-editor:0001"),
      ).toBeTruthy(),
    );
    const saved = (await readTestMockRecord(
      "label-template-editor:0001",
    )) as typeof data;
    expect(saved.labels.find((label) => label.id === "truck")?.color).toBe(
      "#c00000",
    );
  });

  it("空模板的选择提示在右侧详情容器中居中展示", async () => {
    const container = await mountEditor("empty-template");
    const emptyState = container.querySelector(".label-editor-empty");

    expect(emptyState).not.toBeNull();
    expect(emptyState?.querySelector(".ant-empty")?.textContent).toContain(
      "请选择标签",
    );
  });

  it("按机动车范例展示标签树和默认卡车编辑区", async () => {
    const container = await mountEditor();

    const header = container.querySelector(".label-editor-header")!;
    expect(header.querySelector('[role="tablist"]')).not.toBeNull();
    expect(
      header.querySelector<HTMLInputElement>("[data-template-name]")?.value,
    ).toBe("机动车标签模板");
    expect(header.textContent).not.toContain("设置标签");
    expect(header.textContent).not.toContain("重命名");
    expect(header.textContent).not.toContain("创建副本");
    expect(header.textContent).not.toContain("取消");
    expect(header.textContent).not.toContain("保存");

    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(4);
    expect(container.querySelectorAll("[data-global-label-row]")).toHaveLength(
      0,
    );
    expect(
      container.querySelector(".label-editor-sidebar")?.textContent,
    ).toContain("小轿车");
    expect(
      container.querySelector(".label-editor-sidebar")?.textContent,
    ).not.toContain("truck");
    expect(
      [
        ...container.querySelectorAll<HTMLInputElement>(
          ".label-editor-basic-grid input.ant-input",
        ),
      ].map((input) => input.value),
    ).toEqual(["卡车"]);
    expect(
      container.querySelector(".label-editor-detail")?.textContent,
    ).toContain("矩形框");
    expect(
      container.querySelector('[role="group"][aria-label="标签颜色"]'),
    ).not.toBeNull();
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
    ).toBeNull();
    expect(container.textContent).toContain("标签名称");
    expect(container.textContent).toContain("属性名称");
    expect(container.textContent).not.toContain("标签显示名称");
    expect(container.textContent).not.toContain("属性显示名称");
    expect(container.textContent).not.toContain("导出名称");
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
    ).toEqual(["确认", "取消"]);
    expect(container.querySelector(".drag-handle")).toBeNull();
    expect(
      container.querySelector(
        ".label-editor-constraint-tabs.label-editor-segmented",
      ),
    ).toBeNull();
    expect(container.textContent).not.toContain("高级选项");
  });

  it("默认自定义标签，切换全局标签后同步对应基本信息", async () => {
    const container = await mountEditor();
    const workspace = container.querySelector(".label-editor-workspace")!;
    const sidebar = workspace.querySelector(".label-editor-sidebar")!;

    expect(
      sidebar.querySelector('[data-editor-section="label-groups"]'),
    ).not.toBeNull();
    expect(container.querySelectorAll("[data-label-group-tab]")).toHaveLength(
      4,
    );
    expect(
      [...container.querySelectorAll("[data-label-group-tab]")].map((tab) =>
        tab.textContent?.trim(),
      ),
    ).toEqual(["自定义标签", "全局标签", "模型标签", "标签规则"]);
    expect(
      container
        .querySelector('[data-label-group-tab="label"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      container.querySelector<HTMLInputElement>(
        ".label-editor-basic-name-input",
      )?.value,
    ).toBe("卡车");

    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')
      ?.click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(0);
    expect(container.querySelectorAll("[data-global-label-row]")).toHaveLength(
      1,
    );
    expect(sidebar.querySelector(".label-editor-tree-attribute")).toBeNull();
    expect(sidebar.querySelector(".label-editor-tree-option")).toBeNull();
    expect(
      container.querySelector<HTMLInputElement>(
        ".label-editor-basic-name-input",
      )?.value,
    ).toBe("车头");
  });

  it("通过授权门禁后展示所有普通标签并配置唯一模型映射", async () => {
    const container = await mountEditor();
    expect(container.querySelector("[data-model-matching-switch]")).toBeNull();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="model"]')
      ?.click();
    await nextTick();
    const section = container.querySelector(".label-editor-model-matching")!;
    expect(container.querySelector(".label-editor-sidebar")).toBeNull();
    const toggle = section.querySelector<HTMLButtonElement>(
      "[data-model-matching-switch]",
    )!;

    expect(section.textContent).toContain("匹配模型标签");
    expect(section.textContent).not.toContain("对模型预标注提供标签对应关系");
    expect(section.textContent).not.toContain("平台标签");
    expect(section.textContent).not.toContain("模型对应标签");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(section.querySelector("[data-model-matching-body]")).toBeNull();
    expect(container.querySelector("[data-model-matching-detail]")).toBeNull();
    expect(
      container.querySelector(".label-editor-basic-name-input"),
    ).toBeNull();
    expect(container.querySelector(".label-editor-attribute-add")).toBeNull();

    toggle.click();
    await flushAsyncUi();

    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(
      container.querySelectorAll(".label-editor-model-matching-select"),
    ).toHaveLength(4);
    expect(section.querySelector("[data-model-matching-body]")).toBeNull();
    const detail = container.querySelector('[data-model-label-row="truck"]')!;
    expect(detail.querySelector("button")?.textContent).toContain("卡车");
    expect(
      [...container.querySelectorAll(".label-editor-mapping-name")].map(
        (item) => item.textContent?.trim(),
      ),
    ).toEqual(["小轿车", "suv", "公交车", "卡车"]);
    expect(detail.querySelector('[aria-label="模型对应标签"]')).not.toBeNull();

    detail
      .querySelector<HTMLElement>(".ant-select-selector")
      ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    document.body
      .querySelector<HTMLElement>('.ant-select-item-option[title="truck"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="label"]')
      ?.click();
    await nextTick();
    expect(
      container
        .querySelector('[data-label-row="truck"]')
        ?.textContent?.replace(/\s/g, ""),
    ).toContain("已匹配");

    container
      .querySelector<HTMLButtonElement>('[data-label-row="car"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="model"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLElement>(
        '[data-model-label-row="car"] .ant-select-selector',
      )
      ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    const usedModelOption = [
      ...document.body.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ].find((item) => item.textContent?.includes("truck"));
    expect(usedModelOption?.textContent).toContain("已匹配：卡车");
    expect(
      usedModelOption?.classList.contains("ant-select-item-option-disabled"),
    ).toBe(true);
    document.body
      .querySelector<HTMLElement>('.ant-select-item-option[title="car"]')
      ?.click();
    await nextTick();
    expect(
      container.querySelector(
        '[data-model-label-row="car"] .ant-select-selection-item',
      )?.textContent,
    ).toContain("car");
    expect(
      container.querySelector(
        '[data-model-label-row="truck"] .ant-select-selection-item',
      )?.textContent,
    ).toContain("truck");

    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="label"]')
      ?.click();
    await nextTick();
    expect(container.querySelector("[data-model-matching-detail]")).toBeNull();
    expect(
      container.querySelector(".label-editor-basic-name-input"),
    ).not.toBeNull();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="model"]')
      ?.click();
    await nextTick();
    expect(
      container.querySelector("[data-model-matching-detail]"),
    ).not.toBeNull();

    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')
      ?.click();
    await nextTick();
    expect(container.querySelector("[data-model-matching-detail]")).toBeNull();
  });

  it("模型授权校验失败时保持关闭并提示联系管理员", async () => {
    sessionStorage.setItem(
      "label-template-editor:model-matching-authorized",
      "false",
    );
    const container = await mountEditor();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="model"]')
      ?.click();
    await nextTick();
    const toggle = container.querySelector<HTMLButtonElement>(
      "[data-model-matching-switch]",
    )!;

    toggle.click();
    await flushAsyncUi();

    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(document.body.textContent).toContain(
      "当前账号暂无模型标签匹配权限，请联系平台管理员申请授权",
    );
    expect(button(document.body, "我知道了")).not.toBeNull();
  });

  it("关闭模型匹配前二次确认并保留已配置关系", async () => {
    const container = await mountEditor();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="model"]')
      ?.click();
    await nextTick();
    const toggle = container.querySelector<HTMLButtonElement>(
      "[data-model-matching-switch]",
    )!;
    toggle.click();
    await flushAsyncUi();

    container
      .querySelector<HTMLElement>(
        '[data-model-label-row="truck"] .ant-select-selector',
      )
      ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    document.body
      .querySelector<HTMLElement>('.ant-select-item-option[title="truck"]')
      ?.click();
    await nextTick();

    toggle.click();
    await nextTick();
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(document.body.textContent).toContain(
      "关闭后将保留已配置的模型标签关系",
    );

    button(document.body, "确认关闭").click();
    await nextTick();
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(container.querySelector("[data-model-matching-detail]")).toBeNull();

    toggle.click();
    await flushAsyncUi();
    expect(
      container.querySelector(
        '[data-model-label-row="truck"] .ant-select-selection-item',
      )?.textContent,
    ).toContain("truck");
  });

  it("复制普通标签时不继承模型映射", async () => {
    const container = await mountEditor();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="model"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>("[data-model-matching-switch]")
      ?.click();
    await flushAsyncUi();
    container
      .querySelector<HTMLElement>(
        '[data-model-label-row="truck"] .ant-select-selector',
      )
      ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    document.body
      .querySelector<HTMLElement>('.ant-select-item-option[title="truck"]')
      ?.click();
    await nextTick();

    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="label"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-copy-label="truck"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-label-row="truck-copy"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="model"]')
      ?.click();
    await nextTick();

    expect(
      container.querySelector("[data-model-matching-detail]"),
    ).not.toBeNull();
    expect(
      container.querySelector(
        '[data-model-label-row="truck-copy"] .ant-select-selection-item',
      ),
    ).toBeNull();
  });

  it("删除已匹配的普通标签前提示同步解除映射", async () => {
    const container = await mountEditor();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="model"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>("[data-model-matching-switch]")
      ?.click();
    await flushAsyncUi();
    container
      .querySelector<HTMLElement>(
        '[data-model-label-row="truck"] .ant-select-selector',
      )
      ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    document.body
      .querySelector<HTMLElement>('.ant-select-item-option[title="truck"]')
      ?.click();
    await nextTick();

    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="label"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-delete-label="truck"]')
      ?.click();
    await nextTick();

    expect(container.querySelector('[data-label-row="truck"]')).not.toBeNull();
    expect(document.body.textContent).toContain(
      "删除后将同时解除该标签的模型标签映射",
    );
    button(document.body, "确认删除").click();
    await nextTick();
    expect(container.querySelector('[data-label-row="truck"]')).toBeNull();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="model"]')
      ?.click();
    await nextTick();
    expect(
      container.querySelector('[data-model-label-row="truck"]'),
    ).toBeNull();
    expect(container.querySelectorAll("[data-model-label-row]")).toHaveLength(
      3,
    );
  });

  it("测试模板的动作、对象及全局配置可切换，各动作属性保持独立", async () => {
    await writeTestMockRecord("label-template-editor:example", temporalExample);
    const container = await mountEditor("example");
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(6);
    container
      .querySelector<HTMLButtonElement>('[data-label-row="action-grasp"]')!
      .click();
    await nextTick();
    expect(
      [...container.querySelectorAll('[role="tab"]')].map((item) =>
        item.textContent?.trim(),
      ),
    ).toEqual(["操作片段", "画面对象", "整段语义"]);
    expect(
      container.querySelector(".label-editor-basic-grid .ant-select"),
    ).toBeNull();
    expect(container.textContent).toContain("动作属性");
    expect(container.querySelector(".label-editor-color-field")).toBeNull();
    const actorOption = container.querySelector<HTMLInputElement>(
      "[data-attribute-option] input.ant-input",
    )!;
    actorOption.value = "测试抓取主体";
    actorOption.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-label-row="action-lift"]')!
      .click();
    await nextTick();
    const names = [
      ...container.querySelectorAll<HTMLInputElement>(
        ".label-editor-attribute-display-name",
      ),
    ].map((input) => input.value);
    expect(names).toContain("提起高度");
    expect(names).not.toContain("抓取方式");
    expect(
      container.querySelector<HTMLInputElement>(
        "[data-attribute-option] input.ant-input",
      )?.value,
    ).toBe("左手");
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="object"]')!
      .click();
    await nextTick();
    expect(container.querySelector(".label-editor-color-field")).not.toBeNull();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')!
      .click();
    await nextTick();
    expect(container.querySelector(".label-editor-color-field")).toBeNull();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')!
      .click();
    await nextTick();
    expect(container.querySelectorAll("[data-global-label-row]")).toHaveLength(
      2,
    );
    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await vi.waitFor(async () => {
      const saved = (await readTestMockRecord(
        "label-template-editor:example",
      )) as LabelTemplateEditorData;
      expect(
        saved?.labels.find((item) => item.id === "action-grasp")?.attributes[0]
          .children[0].displayName,
      ).toBe("测试抓取主体");
      expect(
        saved?.labels.find((item) => item.id === "action-lift")?.attributes[0]
          .children[0].displayName,
      ).toBe("左手");
    });
  });

  it("具身模板按作用域新增、复制和删除，保存导出后重新进入仍保持分组", async () => {
    await writeTestMockRecord("label-template-editor:example", temporalExample);
    let container = await mountEditor("example");
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="object"]')!
      .click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(3);
    expect(
      container.querySelector(
        ".label-editor-basic-grid .ant-select-selection-item",
      )?.textContent,
    ).toBe("矩形框");
    expect(container.textContent).toContain("对象属性");
    button(container, "新增对象类别").click();
    await nextTick();
    const newName = container.querySelector<HTMLInputElement>(
      '[data-new-label="label"] input.ant-input',
    )!;
    newName.value = "货架";
    newName.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[aria-label="新增对象类别"]')!
      .click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(4);
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="label"]')!
      .click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(6);
    button(container, "新增动作类别").click();
    await nextTick();
    const actionName = container.querySelector<HTMLInputElement>(
      '[data-new-label="label"] input.ant-input',
    )!;
    actionName.value = "检查挂放";
    actionName.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[aria-label="新增动作类别"]')!
      .click();
    await nextTick();
    expect(
      container.querySelector(".label-editor-basic-grid .ant-select"),
    ).toBeNull();
    container
      .querySelector<HTMLButtonElement>('[data-copy-label="action-grasp"]')!
      .click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(8);
    const { data } = await exportDraft(container);
    expect(data.editorKind).toBe("embodied");
    expect(
      data.labels.find((item) => item.displayName === "检查挂放"),
    ).toMatchObject({ scope: "segment" });
    expect(
      data.labels.find((item) => item.id === "action-grasp-copy"),
    ).toMatchObject({ scope: "segment" });
    expect(
      data.labels.find((item) => item.displayName === "货架"),
    ).toMatchObject({ scope: "object", tool: "rectangle" });
    expect(
      data.labels
        .filter((item) => item.scope === "segment")
        .every((item) => item.tool === undefined),
    ).toBe(true);
    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await vi.waitFor(async () =>
      expect(
        await readTestMockRecord("label-template-editor:example"),
      ).toMatchObject({ editorKind: "embodied" }),
    );
    dispose();
    container = await mountEditor("example");
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(8);
    for (const row of [
      ...container.querySelectorAll<HTMLElement>("[data-label-row]"),
    ]) {
      row.querySelector<HTMLButtonElement>("[data-delete-label]")!.click();
      await nextTick();
    }
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(0);
    expect(container.textContent).toContain("请选择动作类别");
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="object"]')!
      .click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(4);
  });

  it("保留标注工具选择并移除 Mask 和高级选项", async () => {
    const container = await mountEditor();
    const openToolOptions = async () => {
      container
        .querySelector<HTMLElement>(
          ".label-editor-basic-grid .ant-select-selector",
        )
        ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      await nextTick();
    };
    await openToolOptions();
    expect(
      [
        ...document.body.querySelectorAll(".ant-select-item-option-content"),
      ].map((item) => item.textContent?.trim()),
    ).not.toContain("Mask");
    expect(container.querySelector(".label-editor-constraints")).toBeNull();
    expect(container.textContent).not.toContain("高级选项");
  });

  it("BEV车道线模板提供四个工具并保存直线选择", async () => {
    const template = await createLabelTemplateMock({
      name: "BEV车道线模板",
      category: "point-cloud",
      dataType: "bev-lane-line",
      description: "",
    });
    const container = await mountEditor(template.id);
    const tabs = [
      ...container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ];
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual([
      "自定义标签",
      "派生标签",
      "全局标签",
    ]);
    tabs[1]!.click();
    await nextTick();
    expect(tabs[1]!.getAttribute("aria-selected")).toBe("true");
    expect(
      container.querySelector('[data-editor-section="label-groups"]'),
    ).toBeTruthy();
    tabs[0]!.click();
    await nextTick();
    const groups = container.querySelector(
      '[data-editor-section="label-groups"]',
    )!;
    button(groups, "新增标签").click();
    await nextTick();
    const row = container.querySelector('[data-new-label="label"]')!;
    const name = row.querySelector<HTMLInputElement>("input.ant-input")!;
    name.value = "车道线";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    row
      .querySelector<HTMLButtonElement>('button[aria-label="新增标签"]')!
      .click();
    await nextTick();

    const toolSelect = container.querySelector<HTMLElement>(
      ".label-editor-basic-grid .ant-select-selector",
    )!;
    expect(toolSelect.textContent?.trim()).toBe("矩形");
    toolSelect.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    const options = [
      ...document.body.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ];
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "矩形",
      "折线",
      "多边形",
      "直线",
    ]);
    options[3]!.click();
    await nextTick();
    button(container, "确认").click();

    await vi.waitFor(async () => {
      const saved = await readTestMockRecord(
        `label-template-editor:${template.id}`,
      );
      expect(saved).toMatchObject({ labels: [{ tool: "straight-line" }] });
    });
    dispose();
    const reopened = await mountEditor(template.id);
    expect(
      reopened
        .querySelector(".label-editor-basic-grid .ant-select-selector")
        ?.textContent?.trim(),
    ).toBe("直线");
  });

  it("BEV派生标签可保存超过两个基标签及中心线距离", async () => {
    const template = await createLabelTemplateMock({
      name: "BEV车道线模板",
      category: "point-cloud",
      dataType: "bev-lane-line",
      description: "",
    });
    const draft = await getLabelTemplateEditorData("0001");
    await writeTestMockRecord(`label-template-editor:${template.id}`, {
      ...draft,
      labels: [
        { ...draft.labels[0]!, tool: "line" },
        { ...draft.labels[1]!, tool: "straight-line" },
        { ...draft.labels[2]!, tool: "rectangle" },
        { ...draft.labels[3]!, tool: "line" },
      ],
    });
    const container = await mountEditor(template.id);
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="derived"]')!
      .click();
    await nextTick();
    button(
      container.querySelector('[data-editor-section="label-groups"]')!,
      "新增标签",
    ).click();
    await nextTick();
    const row = container.querySelector('[data-new-label="label"]')!;
    const name = row.querySelector<HTMLInputElement>("input.ant-input")!;
    name.value = "中心线";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    row
      .querySelector<HTMLButtonElement>('button[aria-label="新增标签"]')!
      .click();
    await nextTick();
    const distance = container.querySelector<HTMLInputElement>(
      'input[aria-label="单边绘制距离"]',
    )!;
    expect(distance.value).toBe("30");
    expect(
      container.querySelector("#label-editor-distance-unit")?.textContent,
    ).toBe("cm");
    expect(container.querySelector('[aria-label="基标签"]')).toBeTruthy();
    expect(container.querySelector('[aria-label="子线"]')).toBeNull();
    const selects = container.querySelectorAll<HTMLElement>(
      ".label-editor-basic-grid .ant-select-selector",
    );
    selects[1]!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    const options = [
      ...document.body.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ];
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      draft.labels[0]!.displayName,
      draft.labels[1]!.displayName,
      draft.labels[3]!.displayName,
    ]);
    for (const option of options) {
      option.click();
      await nextTick();
    }
    button(container, "确认").click();
    await vi.waitFor(async () => {
      const saved = await getLabelTemplateEditorData(template.id);
      expect(saved.derivedLabels).toMatchObject([
        {
          displayName: "中心线",
          tool: "derived-center",
          derivation: {
            sourceLabelIds: [
              draft.labels[0]!.id,
              draft.labels[1]!.id,
              draft.labels[3]!.id,
            ],
            singleSideDistance: 30,
          },
        },
      ]);
      expect(saved.labels).toHaveLength(4);
    });
  });

  it("BEV派生标签只列出自定义线型和其他派生标签", async () => {
    const template = await createLabelTemplateMock({
      name: bevExample.name,
      category: "point-cloud",
      dataType: "bev-lane-line",
      description: "",
    });
    await writeTestMockRecord(
      `label-template-editor:${template.id}`,
      bevExample,
    );
    const container = await mountEditor(template.id);
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="derived"]')!
      .click();
    await nextTick();
    const panel = container.querySelector("#label-editor-derivation-content")!;
    expect(panel.textContent).toContain("车道线");
    expect(panel.textContent).toContain("路缘线");
    expect(panel.textContent).toContain("待转区域");
    expect(
      panel.querySelector<HTMLInputElement>('input[aria-label="单边绘制距离"]')
        ?.value,
    ).toBe("40");
    const sourceSelector = panel.querySelector<HTMLElement>(
      ".ant-select-selector",
    )!;
    const visibleOptions = () =>
      [
        ...document.body.querySelectorAll(
          ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option",
        ),
      ].map((item) => item.textContent?.trim());
    sourceSelector.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true }),
    );
    await nextTick();
    expect(visibleOptions()).toEqual([
      "车道线",
      "路缘线",
      "停止线",
      "待转区域",
      "引导线",
    ]);
    sourceSelector.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true }),
    );
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-label-row="guide-line"]')!
      .click();
    await nextTick();
    expect(panel.textContent).toContain("中心线");
    expect(panel.querySelector('[aria-label="单边绘制距离"]')).toBeNull();
    sourceSelector.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true }),
    );
    await nextTick();
    expect(visibleOptions()).toEqual([
      "车道线",
      "路缘线",
      "停止线",
      "待转区域",
      "中心线",
    ]);
    button(container, "确认").click();
    await vi.waitFor(async () => {
      const saved = await getLabelTemplateEditorData(template.id);
      expect(saved.derivedLabels).toMatchObject(bevExample.derivedLabels);
    });
  });

  it("BEV折线可配置并恢复动态颜色和动态线性", async () => {
    const template = await createLabelTemplateMock({
      name: "BEV车道线模板",
      category: "point-cloud",
      dataType: "bev-lane-line",
      description: "",
    });
    const draft = await getLabelTemplateEditorData("0001");
    await writeTestMockRecord(`label-template-editor:${template.id}`, {
      ...draft,
      labels: [{ ...draft.labels[0]!, tool: "line", attributes: [] }],
    });
    const container = await mountEditor(template.id);
    const toggle = (name: string) =>
      container.querySelector<HTMLButtonElement>(
        `[role="switch"][aria-label="${name}"]`,
      )!;
    const field = (name: string) =>
      [
        ...container.querySelectorAll<HTMLInputElement>(
          "[data-attribute-row] input",
        ),
      ]
        .find((input) => input.value === name)
        ?.closest("[data-attribute-row]");
    toggle("动态颜色").click();
    await nextTick();
    expect(field("Line Style")).toBeUndefined();
    expect(
      field("Line Color")!.querySelector(".ant-select-disabled"),
    ).toBeTruthy();
    const colorName =
      field("Line Color")!.querySelector<HTMLInputElement>("input")!;
    expect(colorName.disabled).toBe(false);
    colorName.value = "分段颜色";
    colorName.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const rgb = container.querySelector<HTMLInputElement>(
      '[data-attribute-option] input[placeholder="#RRGGBB"]',
    )!;
    expect(rgb.value).toBe("");
    expect(container.querySelectorAll("[data-attribute-option]")).toHaveLength(
      1,
    );
    rgb.value = "12AB34";
    rgb.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const picker = container.querySelector<HTMLInputElement>(
      '[data-attribute-option] input[type="color"]',
    )!;
    await vi.waitFor(() => expect(picker.value).toBe("#12ab34"));
    picker.value = "#345678";
    picker.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(rgb.value).toBe("#345678"));
    toggle("动态颜色").click();
    await nextTick();
    expect(field("分段颜色")).toBeUndefined();
    toggle("动态颜色").click();
    toggle("动态线性").click();
    await nextTick();
    expect(container.querySelectorAll("[data-attribute-option]")).toHaveLength(
      1,
    );
    container
      .querySelector<HTMLElement>(
        "[data-attribute-option] .ant-select-selector",
      )!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    const options = [
      ...document.body.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ];
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "实线",
      "虚线",
    ]);
    options[1]!.click();
    await nextTick();
    button(container, "确认").click();
    await vi.waitFor(async () => {
      const saved = await getLabelTemplateEditorData(template.id);
      expect(saved.labels[0]!.attributes).toMatchObject([
        {
          displayName: "分段颜色",
          exportName: "分段颜色",
          lineOptionEnabled: true,
          children: [{ value: "#345678" }],
        },
        {
          displayName: "Line Style",
          lineOptionEnabled: true,
          children: [{ value: "dashed" }],
        },
      ]);
    });
    dispose();
    const reopened = await mountEditor(template.id);
    expect(
      reopened
        .querySelector('[aria-label="动态颜色"]')
        ?.getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      reopened
        .querySelector('[aria-label="动态线性"]')
        ?.getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("BEV折线可独立保存每项属性的子线开关", async () => {
    const template = await createLabelTemplateMock({
      name: "BEV车道线模板",
      category: "point-cloud",
      dataType: "bev-lane-line",
      description: "",
    });
    const draft = await getLabelTemplateEditorData("0001");
    const label = { ...draft.labels[0]!, tool: "line" };
    await writeTestMockRecord(`label-template-editor:${template.id}`, {
      ...draft,
      labels: [label, { ...draft.labels[1]!, tool: "rectangle" }],
    });

    const container = await mountEditor(template.id);
    const subLineSwitch = '[role="switch"][aria-label="子线"]';
    const toggle = container.querySelector<HTMLButtonElement>(subLineSwitch)!;
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    toggle.click();
    await nextTick();
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    button(container, "确认").click();

    await vi.waitFor(async () => {
      const saved = await readTestMockRecord(
        `label-template-editor:${template.id}`,
      );
      expect(saved).toMatchObject({
        labels: [{ attributes: [{ subLine: true }] }, { tool: "rectangle" }],
      });
    });
    dispose();
    const reopened = await mountEditor(template.id);
    expect(
      reopened.querySelector(subLineSwitch)?.getAttribute("aria-checked"),
    ).toBe("true");
    reopened.querySelectorAll<HTMLElement>("[data-label-row]")[1]!.click();
    await nextTick();
    expect(reopened.querySelector(subLineSwitch)).toBeNull();
  });

  it("支持新增、复制和删除标签并按当前顺序排列", async () => {
    const container = await mountEditor();

    button(
      container.querySelector('[data-editor-section="label-groups"]')!,
      "新增标签",
    ).click();
    await nextTick();
    expect(container.querySelectorAll("[data-label-row]")).toHaveLength(4);
    const newRow = container.querySelector('[data-new-label="label"]')!;
    expect(newRow.querySelector(".ant-select")).toBeNull();
    const addButton = newRow.querySelector<HTMLButtonElement>(
      'button[aria-label="新增标签"]',
    )!;
    expect(addButton.disabled).toBe(true);
    const inputs = newRow.querySelectorAll<HTMLInputElement>("input.ant-input");
    expect(inputs).toHaveLength(1);
    inputs[0]!.value = "新标签";
    inputs[0]!.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const enabledAddButton = newRow.querySelector<HTMLButtonElement>(
      'button[aria-label="新增标签"]',
    )!;
    expect(enabledAddButton.disabled).toBe(false);
    enabledAddButton.click();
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

  it.each(["label", "global"] as const)(
    "新建%s标签无默认属性，保存回显后主动新增才生成第一行",
    async (kind) => {
      let container = await mountEditor();
      if (kind === "global") {
        container
          .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')!
          .click();
        await nextTick();
      }
      button(
        container.querySelector('[data-editor-section="label-groups"]')!,
        "新增标签",
      ).click();
      await nextTick();
      const newRow = container.querySelector(`[data-new-label="${kind}"]`)!;
      const name = newRow.querySelector<HTMLInputElement>("input.ant-input")!;
      name.value = "无属性新标签";
      name.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
      newRow
        .querySelector<HTMLButtonElement>('button[aria-label="新增标签"]')!
        .click();
      await nextTick();
      expect(container.querySelectorAll("[data-attribute-row]")).toHaveLength(
        0,
      );
      expect(
        container.querySelector("[data-attribute-value-config]"),
      ).toBeNull();
      const { data } = await exportDraft(container);
      const collection = kind === "label" ? data.labels : data.globalLabels;
      const created = collection.find(
        (item) => item.displayName === "无属性新标签",
      )!;
      expect(created.attributes).toEqual([]);
      button(container.querySelector("[data-editor-footer]")!, "确认").click();
      await vi.waitFor(async () => {
        const saved = await getLabelTemplateEditorData("0001");
        const savedLabels =
          kind === "label" ? saved.labels : saved.globalLabels;
        expect(
          savedLabels.find((item) => item.id === created.id)?.attributes,
        ).toEqual([]);
      });
      dispose();
      container = await mountEditor();
      if (kind === "global") {
        container
          .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')!
          .click();
        await nextTick();
      }
      container
        .querySelector<HTMLElement>(
          kind === "label"
            ? `[data-label-row="${created.id}"]`
            : `[data-global-label-row="${created.id}"]`,
        )!
        .click();
      await nextTick();
      expect(container.querySelectorAll("[data-attribute-row]")).toHaveLength(
        0,
      );
      button(container, "新增属性").click();
      await nextTick();
      expect(container.querySelectorAll("[data-attribute-row]")).toHaveLength(
        1,
      );
      expect(
        container.querySelector('[data-attribute-value-config="text"]'),
      ).not.toBeNull();
    },
  );

  it.each(["label", "global"] as const)(
    "%s 标签可删除最后一条属性，导出和保存回显保留空列表",
    async (kind) => {
      let container = await mountEditor();
      if (kind === "global") {
        container
          .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')!
          .click();
        await nextTick();
      }
      const rows = () => container.querySelectorAll("[data-attribute-row]");
      const remove = () =>
        container.querySelector<HTMLButtonElement>('[aria-label="删除属性"]')!;
      expect(rows()).toHaveLength(1);
      expect(remove().disabled).toBe(false);
      remove().click();
      await nextTick();
      expect(rows()).toHaveLength(0);
      expect(
        container.querySelector("[data-attribute-value-config]"),
      ).toBeNull();
      const { data: json } = await exportDraft(container);
      const collection = kind === "label" ? json.labels : json.globalLabels;
      const labelId = kind === "label" ? "truck" : "headstock";
      expect(
        collection.find((item) => item.id === labelId)?.attributes,
      ).toEqual([]);
      expect(rows()).toHaveLength(0);
      button(container, "新增属性").click();
      await nextTick();
      expect(rows()).toHaveLength(1);
      expect(
        container.querySelector('[data-attribute-value-config="text"]'),
      ).not.toBeNull();
      expect(remove().disabled).toBe(false);
      remove().click();
      await nextTick();
      expect(rows()).toHaveLength(0);
      button(container.querySelector("[data-editor-footer]")!, "确认").click();
      await nextTick();
      dispose();
      container = await mountEditor();
      if (kind === "global") {
        container
          .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')!
          .click();
        await nextTick();
      }
      expect(rows()).toHaveLength(0);
      expect(button(container, "新增属性")).toBeDefined();
    },
  );

  it("基本信息和属性信息独立收起，重新展开保留输入及属性实例", async () => {
    const container = await mountEditor();
    const input = container.querySelector<HTMLInputElement>(
      ".label-editor-basic-name-input",
    )!;
    input.value = "保留折叠草稿";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const basic = container.querySelector<HTMLElement>(
      "#label-editor-basic-content",
    )!;
    const attributes = container.querySelector<HTMLElement>(
      "#label-editor-attributes-content",
    )!;
    const attributeInput = attributes.querySelector("input");
    container
      .querySelector<HTMLButtonElement>('[aria-label="收起基本信息"]')!
      .click();
    await nextTick();
    expect(basic.style.display).toBe("none");
    expect(attributes.style.display).not.toBe("none");
    container
      .querySelector<HTMLButtonElement>('[aria-label="收起属性信息"]')!
      .click();
    await nextTick();
    expect(attributes.style.display).toBe("none");
    container
      .querySelector<HTMLButtonElement>('[aria-label="展开基本信息"]')!
      .click();
    container
      .querySelector<HTMLButtonElement>('[aria-label="展开属性信息"]')!
      .click();
    await nextTick();
    expect(basic.style.display).not.toBe("none");
    expect(attributes.style.display).not.toBe("none");
    expect(basic.querySelector("input")).toBe(input);
    expect(input.value).toBe("保留折叠草稿");
    expect(attributes.querySelector("input")).toBe(attributeInput);
  });

  it("仅从底部新增属性，保留删除和展开收起类型配置", async () => {
    const container = await mountEditor();
    const attributeRows = () =>
      container.querySelectorAll(
        "[data-attribute-target='attributes'][data-attribute-row]",
      );
    expect(attributeRows()).toHaveLength(1);
    expect(
      container.querySelector('[data-attribute-value-config="text"]'),
    ).not.toBeNull();

    attributeRows()[0]
      ?.querySelector<HTMLButtonElement>("[data-toggle-attribute]")
      ?.click();
    await nextTick();
    expect(attributeRows()).toHaveLength(1);
    expect(container.querySelector("[data-attribute-value-config]")).toBeNull();
    attributeRows()[0]
      ?.querySelector<HTMLButtonElement>("[data-toggle-attribute]")
      ?.click();
    await nextTick();
    expect(
      container.querySelector('[data-attribute-value-config="text"]'),
    ).not.toBeNull();

    expect(container.querySelector('[aria-label="新增同级属性"]')).toBeNull();
    expect(container.querySelector('[aria-label="删除属性"]')).not.toBeNull();
    button(container, "新增属性").click();
    await nextTick();
    expect(attributeRows()).toHaveLength(2);
    expect(
      container.querySelectorAll("[data-attribute-value-config]"),
    ).toHaveLength(1);

    attributeRows()[0]
      ?.querySelector<HTMLButtonElement>("[data-toggle-attribute]")
      ?.click();
    await nextTick();
    expect(
      container.querySelectorAll("[data-attribute-value-config]"),
    ).toHaveLength(1);

    expect(
      container.querySelectorAll(
        "[data-attribute-target='keypointAttributes']",
      ),
    ).toHaveLength(0);
  });

  it("是否必填开关显示是或否，收起后可切换并保存回显", async () => {
    const container = await mountEditor();

    const config = container.querySelector<HTMLElement>(
      '[data-attribute-value-config="text"]',
    )!;
    expect(config.querySelectorAll("[role='switch']")).toHaveLength(0);
    expect(config.textContent).not.toContain("是否只读");

    const row = container.querySelector<HTMLElement>("[data-attribute-row]")!;
    const required = row.querySelector<HTMLButtonElement>(
      '[role="switch"][aria-label="是否必填"]',
    )!;
    expect(required).not.toBeNull();
    expect(row.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    expect(required.getAttribute("aria-checked")).toBe("false");
    expect(
      row.querySelector(".label-editor-attribute-required")?.textContent,
    ).toBe("否");
    row.querySelector<HTMLButtonElement>("[data-toggle-attribute]")?.click();
    await nextTick();

    expect(container.querySelector("[data-attribute-value-config]")).toBeNull();
    required.click();
    await nextTick();
    expect(required.getAttribute("aria-checked")).toBe("true");
    expect(row.textContent).not.toContain("只读");
    expect(
      row.querySelector(".label-editor-attribute-required")?.textContent,
    ).toBe("是");
    required.click();
    await nextTick();
    expect(required.getAttribute("aria-checked")).toBe("false");
    expect(
      row.querySelector(".label-editor-attribute-required")?.textContent,
    ).toBe("否");
    required.click();
    await nextTick();
    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await vi.waitFor(async () =>
      expect(
        await readTestMockRecord("label-template-editor:0001"),
      ).toBeTruthy(),
    );
    const saved = (await readTestMockRecord("label-template-editor:0001")) as {
      labels: Array<{ id: string; attributes: Array<{ required: boolean }> }>;
    };
    expect(
      saved.labels.find((label) => label.id === "truck")?.attributes[0]
        ?.required,
    ).toBe(true);
    dispose();
    const reopened = await mountEditor();
    expect(
      reopened
        .querySelector('[role="switch"][aria-label="是否必填"]')
        ?.getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("属性值类型支持六类配置，并仅在枚举类型下新增二级枚举项", async () => {
    const container = await mountEditor();

    const row = container.querySelector<HTMLElement>("[data-attribute-row]")!;
    expect(row.querySelector("[data-add-child-attribute]")).toBeNull();
    expect(
      container.querySelector('[data-attribute-value-config="text"]'),
    ).not.toBeNull();

    const typeSelector = row.querySelector<HTMLElement>(
      ".label-editor-attribute-type .ant-select-selector",
    )!;
    typeSelector.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    expect(
      [
        ...document.body.querySelectorAll(".ant-select-item-option-content"),
      ].map((item) => item.textContent?.trim()),
    ).toEqual(["数值", "文本", "日期", "布尔", "枚举", "JSON"]);

    document.body
      .querySelector<HTMLElement>('.ant-select-item-option[title="数值"]')
      ?.click();
    await nextTick();
    expect(
      container.querySelector('[data-attribute-value-config="number"]'),
    ).not.toBeNull();
    expect(
      container.querySelectorAll(
        '[data-attribute-value-config="number"] .ant-input-number',
      ),
    ).toHaveLength(3);

    typeSelector.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    document.body
      .querySelector<HTMLElement>('.ant-select-item-option[title="枚举"]')
      ?.click();
    await nextTick();
    expect(row.querySelector("[data-add-child-attribute]")).toBeNull();
    expect(
      container.querySelector('[data-attribute-value-config="enum"]'),
    ).not.toBeNull();
    expect(container.querySelectorAll("[data-attribute-option]")).toHaveLength(
      1,
    );
    expect(
      container.querySelectorAll("[data-attribute-option] input.ant-input"),
    ).toHaveLength(3);
    expect(
      container.querySelectorAll("[data-attribute-option] input[type='radio']"),
    ).toHaveLength(1);

    row.querySelector<HTMLButtonElement>("[data-enum-multiple]")!.click();
    await nextTick();
    expect(
      container.querySelectorAll(
        "[data-attribute-option] input[type='checkbox']",
      ),
    ).toHaveLength(1);

    container
      .querySelector<HTMLButtonElement>(
        '[data-attribute-option] [aria-label="添加枚举项"]',
      )!
      .click();
    await nextTick();
    expect(container.querySelectorAll("[data-attribute-option]")).toHaveLength(
      2,
    );
  });

  it("日期、布尔和 JSON 类型展示各自配置控件", async () => {
    const container = await mountEditor();

    const chooseType = async (name: string) => {
      container
        .querySelector<HTMLElement>(
          ".label-editor-attribute-type .ant-select-selector",
        )
        ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      await nextTick();
      document.body
        .querySelector<HTMLElement>(`.ant-select-item-option[title="${name}"]`)
        ?.click();
      await nextTick();
    };

    await chooseType("日期");
    expect(
      container.querySelector(
        '[data-attribute-value-config="date"] .ant-picker',
      ),
    ).not.toBeNull();

    await chooseType("布尔");
    expect(
      container.querySelector(
        '[data-attribute-value-config="boolean"] .ant-select',
      ),
    ).not.toBeNull();

    await chooseType("JSON");
    const jsonConfig = container.querySelector(
      '[data-attribute-value-config="json"]',
    )!;
    expect(jsonConfig.textContent).toContain("不设置默认值");
    expect(jsonConfig.querySelectorAll("[role='switch']")).toHaveLength(0);
    expect(
      container.querySelectorAll('[data-attribute-row] [role="switch"]'),
    ).toHaveLength(1);
  });

  it("全局标签属性支持底部新增、子级和布尔默认选择", async () => {
    const container = await mountEditor();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')
      ?.click();
    await nextTick();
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
      ["是", "yes", ""],
      ["否", "no", ""],
    ]);
    expect(
      options()[0]?.querySelector<HTMLInputElement>('input[type="radio"]')
        ?.checked,
    ).toBe(true);

    button(container, "新增属性").click();
    await nextTick();
    expect(rows()).toHaveLength(2);

    rows()[0]
      ?.querySelector<HTMLButtonElement>("[data-toggle-attribute]")
      ?.click();
    await nextTick();
    options()[0]!
      .querySelector<HTMLButtonElement>('[aria-label="添加枚举项"]')!
      .click();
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

  it("枚举多选开关显示是或否，收起时可切换并保留默认项互斥与保存", async () => {
    const container = await mountEditor();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')!
      .click();
    await nextTick();
    const row = container.querySelector<HTMLElement>("[data-attribute-row]")!;
    const defaults = () => [
      ...container.querySelectorAll<HTMLInputElement>(
        '[data-attribute-option] input[type="checkbox"], [data-attribute-option] input[type="radio"]',
      ),
    ];
    const multiple = row.querySelector<HTMLButtonElement>(
      '[role="switch"][aria-label="是否多选"]',
    )!;
    expect(multiple).not.toBeNull();
    expect(multiple.getAttribute("aria-checked")).toBe("false");
    expect(
      row
        .querySelector(".label-editor-attribute-multiple")
        ?.textContent?.trim(),
    ).toBe("否");
    expect(row.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    expect(
      row.querySelector('[role="switch"][aria-label="是否必填"]'),
    ).not.toBeNull();
    row.querySelector<HTMLButtonElement>("[data-toggle-attribute]")!.click();
    await nextTick();
    multiple.click();
    await nextTick();
    expect(multiple.getAttribute("aria-checked")).toBe("true");
    expect(
      row
        .querySelector(".label-editor-attribute-multiple")
        ?.textContent?.trim(),
    ).toBe("是");
    expect(container.querySelector("[data-attribute-value-config]")).toBeNull();
    row.querySelector<HTMLButtonElement>("[data-toggle-attribute]")!.click();
    await nextTick();
    expect(defaults().map((input) => input.type)).toEqual([
      "checkbox",
      "checkbox",
    ]);
    defaults()[1]!.click();
    await nextTick();
    expect(defaults().map((input) => input.checked)).toEqual([true, true]);
    multiple.click();
    await nextTick();
    expect(multiple.getAttribute("aria-checked")).toBe("false");
    expect(
      row
        .querySelector(".label-editor-attribute-multiple")
        ?.textContent?.trim(),
    ).toBe("否");
    expect(defaults().map((input) => input.type)).toEqual(["radio", "radio"]);
    expect(defaults().map((input) => input.checked)).toEqual([true, false]);
    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await vi.waitFor(async () =>
      expect(
        await readTestMockRecord("label-template-editor:0001"),
      ).toBeTruthy(),
    );
    const saved = (await readTestMockRecord("label-template-editor:0001")) as {
      globalLabels: Array<{
        attributes: Array<{
          optionsMultiple: boolean;
          children: Array<{ isDefault: boolean }>;
        }>;
      }>;
    };
    expect(saved.globalLabels[0]?.attributes[0]?.optionsMultiple).toBe(false);
    expect(
      saved.globalLabels[0]?.attributes[0]?.children.map(
        (option) => option.isDefault,
      ),
    ).toEqual([true, false]);
  });

  it("仅含枚举属性时显示是否多选列，其他类型不显示多选开关", async () => {
    const container = await mountEditor();
    const heading = () =>
      container.querySelector(".label-editor-attribute-columns")!.textContent;
    expect(heading()).not.toContain("是否多选");
    const selector = container.querySelector<HTMLElement>(
      ".label-editor-attribute-type .ant-select-selector",
    )!;
    selector.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    document.body
      .querySelector<HTMLElement>('.ant-select-item-option[title="枚举"]')!
      .click();
    await nextTick();
    expect(heading()).toContain("是否多选");
    button(container, "新增属性").click();
    await nextTick();
    const rows = container.querySelectorAll("[data-attribute-row]");
    expect(rows).toHaveLength(2);
    expect(rows[0]!.querySelector('[aria-label="是否多选"]')).not.toBeNull();
    expect(rows[1]!.querySelector('[aria-label="是否多选"]')).toBeNull();
    rows[0]!
      .querySelector<HTMLButtonElement>('[aria-label="删除属性"]')!
      .click();
    await nextTick();
    expect(heading()).not.toContain("是否多选");
    expect(container.querySelector('[aria-label="是否多选"]')).toBeNull();
  });

  it("枚举项行内加号可添加，删除全部后仍可重新添加首项", async () => {
    const container = await mountEditor();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')!
      .click();
    await nextTick();
    const options = () =>
      container.querySelectorAll<HTMLElement>("[data-attribute-option]");
    const addOption = options()[0]!.querySelector<HTMLButtonElement>(
      '[aria-label="添加枚举项"]',
    );
    expect(addOption).not.toBeNull();
    addOption!.click();
    await nextTick();
    expect(options()).toHaveLength(3);
    expect(
      options()[0]!.querySelector<HTMLInputElement>('input[type="text"]')!
        .value,
    ).toBe("是");
    while (options().length) {
      options()[0]!
        .querySelector<HTMLButtonElement>('[aria-label="删除枚举项"]')!
        .click();
      await nextTick();
    }
    expect(options()).toHaveLength(0);
    container
      .querySelector<HTMLButtonElement>('[aria-label="添加枚举项"]')!
      .click();
    await nextTick();
    expect(options()).toHaveLength(1);
    expect(
      options()[0]!.querySelector<HTMLInputElement>('input[type="text"]')!
        .value,
    ).toBe("");
  });

  it("切换标签组时保留各组上次选中的标签", async () => {
    const container = await mountEditor();
    container
      .querySelector<HTMLButtonElement>('[data-label-row="car"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')
      ?.click();
    await nextTick();
    expect(container.querySelectorAll("[data-global-label-row]")).toHaveLength(
      1,
    );
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="label"]')
      ?.click();
    await nextTick();
    expect(
      container
        .querySelector<HTMLButtonElement>('[data-label-row="car"]')
        ?.classList.contains("is-selected"),
    ).toBe(true);
  });

  it("全局标签独立配置，不展示普通标签的标注工具", async () => {
    const container = await mountEditor();

    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[data-global-label-row="headstock"]')
      ?.click();
    await nextTick();
    expect(
      container.querySelector(".label-editor-detail")?.textContent,
    ).toContain("属性信息");
    expect(
      container.querySelector(".label-editor-detail")?.textContent,
    ).not.toContain("标注工具");
    expect(container.textContent).not.toContain("高级选项");
  });

  it("支持直接修改模板名称、底部确认和取消", async () => {
    const close = vi.fn();
    const container = await mountEditorWithEvents({ onClose: close });
    const nameInput = container.querySelector<HTMLInputElement>(
      "[data-template-name]",
    )!;
    nameInput.value = "机动车训练模板";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();

    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await nextTick();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(
      JSON.stringify(await readTestMockRecord("label-template-editor:0001")),
    ).toContain("机动车训练模板");

    close.mockReset();
    button(container.querySelector("[data-editor-footer]")!, "取消").click();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
  });

  it("名称与编辑内容只提交一次快照，列表同步读取保存名称", async () => {
    const close = vi.fn();
    const container = await mountEditorWithEvents({ onClose: close });
    const nameInput = container.querySelector<HTMLInputElement>(
      "[data-template-name]",
    )!;
    nameInput.value = "一致保存的名称";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const request = vi.spyOn(globalThis, "fetch");
    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await nextTick();
    await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(
      request.mock.calls.filter(([, init]) => init?.method === "PUT"),
    ).toHaveLength(1);
    const { getLabelTemplateMock } = await import("../mock-data");
    expect((await getLabelTemplateMock("0001"))?.name).toBe("一致保存的名称");
    await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
  });

  it("存储失败保留编辑内容且不关闭，恢复后可重试保存", async () => {
    const close = vi.fn();
    const container = await mountEditorWithEvents({ onClose: close });
    const nameInput = container.querySelector<HTMLInputElement>(
      "[data-template-name]",
    )!;
    nameInput.value = "存储失败后重试";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const write = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("disk unavailable"));
    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await nextTick();
    expect(close).not.toHaveBeenCalled();
    expect(nameInput.value).toBe("存储失败后重试");
    await vi.waitFor(() =>
      expect(container.querySelector(".ant-btn-loading")).toBeNull(),
    );
    write.mockRestore();
    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await nextTick();
    await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(
      JSON.stringify(await readTestMockRecord("label-template-editor:0001")),
    ).toContain("存储失败后重试");
  });

  it("历史草稿存在重复的模型标签映射时禁止保存", async () => {
    const data = await getLabelTemplateEditorData("0001");
    data.modelMatchingEnabled = true;
    data.modelLabelMatches = [
      { labelId: "car", modelLabel: "truck" },
      { labelId: "suv", modelLabel: "truck" },
    ];
    await writeTestMockRecord("label-template-editor:0001", data);
    const close = vi.fn();
    const container = await mountEditorWithEvents({ onClose: close });

    button(container.querySelector("[data-editor-footer]")!, "确认").click();
    await nextTick();

    expect(close).not.toHaveBeenCalled();
    expect(localStorage.getItem("label-template-editor:0001")).toBeNull();
  });
});
