import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";

import AnnotationDetailPanel from "./AnnotationDetailPanel.vue";
import type { ImageAnnotationResult } from "../types";

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

function mountPanel(
  result: ImageAnnotationResult,
  qualityOptions?: {
    qualityMode: boolean;
    qualityComment: { reason: string; type: "must-fix" | "suggestion" };
    globalTag?: boolean;
    requiredObjectName?: boolean;
    showAttributeSync?: boolean;
    attributeSyncDisabled?: boolean;
  },
) {
  const currentResult = ref(result);
  const onUpdate = vi.fn((patch: Partial<ImageAnnotationResult>) => {
    currentResult.value = { ...currentResult.value, ...patch };
  });
  const onQualityCommentSave = vi.fn();
  const onQualityCommentUpdate = vi.fn();
  const onAttributeSync = vi.fn();
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(() =>
    h(AnnotationDetailPanel, {
      result: currentResult.value,
      labelOptions: ["小轿车", "公交车", "卡车", "行人", "摩托车"],
      isGlobalTag: qualityOptions?.globalTag,
      requiredObjectName: qualityOptions?.requiredObjectName,
      isQualityMode: qualityOptions?.qualityMode,
      showAttributeSync: qualityOptions?.showAttributeSync,
      attributeSyncDisabled: qualityOptions?.attributeSyncDisabled,
      onAttributeSync,
      showQualityCommentAction: qualityOptions?.qualityMode,
      qualityComment: qualityOptions?.qualityComment,
      onUpdate,
      onQualityCommentSave,
      onQualityCommentUpdate,
    }),
  );
  app.use(Antd).use(i18n).mount(container);
  mountedApps.push(() => app.unmount());
  return {
    container,
    currentResult,
    onUpdate,
    onQualityCommentSave,
    onQualityCommentUpdate,
    onAttributeSync,
  };
}

function createResult(label: string): ImageAnnotationResult {
  return {
    id: "result-1",
    label,
    order: 1,
    x: 10,
    y: 10,
    width: 20,
    height: 20,
    visible: true,
    isAiSuggestion: false,
  };
}

describe("AnnotationDetailPanel attributes", () => {
  it.each([
    { qualityMode: false, globalTag: false, disabled: false, visible: true },
    { qualityMode: false, globalTag: false, disabled: true, visible: true },
    { qualityMode: true, globalTag: false, disabled: false, visible: false },
    { qualityMode: false, globalTag: true, disabled: false, visible: false },
  ])("属性同步入口遵守审核、全局及禁用状态 %j", async (scenario) => {
    const { container, onAttributeSync } = mountPanel(createResult("小轿车"), {
      qualityMode: scenario.qualityMode,
      globalTag: scenario.globalTag,
      qualityComment: { reason: "", type: "must-fix" },
      showAttributeSync: true,
      attributeSyncDisabled: scenario.disabled,
    });
    const button = container.querySelector<HTMLButtonElement>(
      '[aria-label="属性同步"]',
    );
    expect(Boolean(button)).toBe(scenario.visible);
    if (!button) return;
    expect(button.disabled).toBe(scenario.disabled);
    button.click();
    await nextTick();
    expect(onAttributeSync).toHaveBeenCalledTimes(scenario.disabled ? 0 : 1);
  });
  it.each([false, true])(
    "对象名称必填，实时保留空草稿并在修复或撤销时清除错误（全局=%s）",
    async (globalTag) => {
      const { container, currentResult, onUpdate } = mountPanel(
        {
          ...createResult(globalTag ? "环境" : "小轿车"),
          isGlobalTag: globalTag,
        },
        {
          qualityMode: false,
          globalTag,
          requiredObjectName: true,
          qualityComment: { reason: "", type: "must-fix" },
        },
      );
      const input = container.querySelector<HTMLInputElement>(
        '[aria-label="对象名称"]',
      )!;
      expect(input.getAttribute("aria-required")).toBe("true");
      expect(input.closest("label")?.textContent).toContain("*");
      expect(input.disabled).toBe(false);
      for (const value of ["", "   "]) {
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await nextTick();
        expect(onUpdate).toHaveBeenLastCalledWith({ labelName: value });
        expect(input.getAttribute("aria-invalid")).toBe("true");
      }
      currentResult.value = { ...currentResult.value, labelName: "已恢复名称" };
      await nextTick();
      expect(input.value).toBe("已恢复名称");
      expect(input.getAttribute("aria-invalid")).toBe("false");
    },
  );

  it("edits four independent environment radios and follows restored values", async () => {
    const { container, currentResult, onUpdate } = mountPanel(
      {
        ...createResult("环境"),
        id: "global-weather",
        isGlobalTag: true,
        labelName: "环境",
      },
      {
        qualityMode: false,
        globalTag: true,
        qualityComment: { reason: "", type: "must-fix" },
      },
    );
    const checkedLabels = () =>
      [...container.querySelectorAll(".ant-radio-wrapper")]
        .filter((option) => option.querySelector(".ant-radio-checked"))
        .map((option) => option.textContent?.trim());
    expect(checkedLabels()).toEqual(["晴天", "白天", "强光", "干燥"]);
    expect(container.textContent).not.toContain("遮挡程度");
    for (const option of ["雨天", "黄昏", "逆光", "湿滑"]) {
      const radio = [
        ...container.querySelectorAll<HTMLElement>(".ant-radio-wrapper"),
      ].find((item) => item.textContent?.trim() === option);
      radio?.click();
      await nextTick();
    }
    expect(checkedLabels()).toEqual(["雨天", "黄昏", "逆光", "湿滑"]);
    expect(onUpdate).toHaveBeenCalledTimes(4);
    expect(currentResult.value).toMatchObject({
      weather: "雨天",
      timeOfDay: "黄昏",
      lighting: "逆光",
      roadCondition: "湿滑",
    });
    currentResult.value = { ...currentResult.value, weather: "晴天" };
    await nextTick();
    expect(checkedLabels()).toEqual(["晴天", "黄昏", "逆光", "湿滑"]);
  });

  it("keeps environment properties read-only in review while comments remain editable", () => {
    const { container, onUpdate } = mountPanel(
      {
        ...createResult("环境"),
        id: "global-weather",
        isGlobalTag: true,
        labelName: "环境",
      },
      {
        qualityMode: true,
        globalTag: true,
        qualityComment: { reason: "", type: "must-fix" },
      },
    );
    const fields = container.querySelector(".adp-form")!;
    expect(
      fields.querySelectorAll('input[type="radio"][disabled]'),
    ).toHaveLength(14);
    expect(fields.querySelectorAll("input:not([disabled])")).toHaveLength(0);
    expect(
      container.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
    ).toBe(false);
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("edits road radios and lane count independently of environment fields", async () => {
    const { container, currentResult, onUpdate } = mountPanel(
      {
        ...createResult("道路"),
        id: "global-event",
        isGlobalTag: true,
        labelName: "道路",
      },
      {
        qualityMode: false,
        globalTag: true,
        qualityComment: { reason: "", type: "must-fix" },
      },
    );
    const selected = () =>
      [...container.querySelectorAll(".ant-radio-wrapper")]
        .filter((option) => option.querySelector(".ant-radio-checked"))
        .map((option) => option.textContent?.trim());
    expect(selected()).toEqual(["高速", "稀疏", "简单", "十字"]);
    expect(container.textContent).not.toContain("天气");
    expect(container.textContent).not.toContain("特殊事件");
    for (const name of ["停车场", "拥堵", "复杂", "环岛"]) {
      [...container.querySelectorAll<HTMLElement>(".ant-radio-wrapper")]
        .find((option) => option.textContent?.trim() === name)
        ?.click();
      await nextTick();
    }
    const laneInput = container.querySelector<HTMLInputElement>(
      ".ant-input-number-input",
    )!;
    laneInput.value = "4";
    laneInput.dispatchEvent(new Event("input", { bubbles: true }));
    laneInput.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
    await nextTick();
    expect(currentResult.value).toMatchObject({
      roadType: "停车场",
      trafficFlow: "拥堵",
      sceneComplexity: "复杂",
      intersectionType: "环岛",
      laneCount: 4,
    });
    laneInput.value = "";
    laneInput.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(onUpdate).toHaveBeenLastCalledWith({ laneCount: undefined });
    expect(selected()).toEqual(["停车场", "拥堵", "复杂", "环岛"]);
  });

  it("keeps road fields disabled in review without disabling object comments", () => {
    const { container, onUpdate } = mountPanel(
      {
        ...createResult("道路"),
        id: "global-event",
        labelName: "道路",
        isGlobalTag: true,
        laneCount: 3,
      },
      {
        qualityMode: true,
        globalTag: true,
        qualityComment: { reason: "", type: "suggestion" },
      },
    );
    expect(
      container.querySelectorAll(
        '.adp-form:first-of-type input[type="radio"][disabled]',
      ),
    ).toHaveLength(16);
    expect(
      container.querySelector<HTMLInputElement>(".ant-input-number-input")
        ?.disabled,
    ).toBe(true);
    expect(
      container.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
    ).toBe(false);
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("shows real car attributes with the first radio choice and empty door checks", () => {
    const { container, onUpdate } = mountPanel(createResult("小轿车"));
    const labels = [...container.querySelectorAll(".ant-radio-wrapper")];
    const checked = labels.filter((option) =>
      option.querySelector(".ant-radio-checked"),
    );

    expect(container.textContent).toContain("遮挡程度");
    expect(container.textContent).toContain("车牌号");
    expect(container.textContent).toContain("车门打开状态");
    expect(container.textContent).not.toContain("自定义属性");
    expect(checked.map((option) => option.textContent?.trim())).toEqual([
      "无遮挡",
    ]);
    expect(container.querySelectorAll(".ant-checkbox-checked")).toHaveLength(0);

    const door = labels.find(
      (option) => option.textContent?.trim() === "右前门",
    );
    expect(door).toBeUndefined();
    const doorCheckbox = [
      ...container.querySelectorAll(".ant-checkbox-wrapper"),
    ].find((option) => option.textContent?.trim() === "右前门");
    doorCheckbox?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onUpdate).toHaveBeenCalledWith({ openDoors: ["右前门"] });
  });

  it("resets category-specific properties to the new label defaults", async () => {
    const { container, currentResult, onUpdate } = mountPanel({
      ...createResult("小轿车"),
      occlusion: "大部分遮挡",
      licensePlate: "浙A12345",
      openDoors: ["右前门"],
    });
    container
      .querySelector<HTMLElement>(".ant-select-selector")
      ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    const pedestrian = [
      ...document.body.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ].find((option) => option.textContent?.trim() === "行人");
    pedestrian?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();

    expect(onUpdate).toHaveBeenCalledWith({
      label: "行人",
      occlusion: "无遮挡",
      licensePlate: undefined,
      openDoors: undefined,
      wearsMask: "否",
      wearsHelmet: undefined,
    });
    expect(currentResult.value).toMatchObject({
      label: "行人",
      occlusion: "无遮挡",
      wearsMask: "否",
    });
    expect(currentResult.value.licensePlate).toBeUndefined();
    expect(currentResult.value.openDoors).toBeUndefined();
    expect(container.textContent).toContain("是否佩戴口罩");
    expect(container.textContent).not.toContain("车牌号");
  });

  it("makes object properties read-only and saves the embedded quality comment", () => {
    const { container, onQualityCommentSave } = mountPanel(
      createResult("小轿车"),
      {
        qualityMode: true,
        qualityComment: { reason: "车牌号未填写", type: "must-fix" },
      },
    );

    expect(
      container
        .querySelector(".ant-select")
        ?.classList.contains("ant-select-disabled"),
    ).toBe(true);
    expect(
      container.querySelectorAll("input[disabled]").length,
    ).toBeGreaterThan(0);
    expect(
      container.querySelector<HTMLTextAreaElement>("textarea")?.value,
    ).toBe("车牌号未填写");
    expect(container.querySelector<HTMLTextAreaElement>("textarea")?.rows).toBe(
      1,
    );
    expect(
      container.querySelector(".adp-quality-comment-header")?.textContent,
    ).toContain("对象批注");
    expect(
      container.querySelector(".adp-quality-comment-divider"),
    ).not.toBeNull();
    const saveButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "保存",
    );
    expect(saveButton).toBeDefined();
    saveButton?.click();
    expect(onQualityCommentSave).toHaveBeenCalledTimes(1);
  });

  it("shows the object comment form for global tags", () => {
    const { container, onQualityCommentSave } = mountPanel(
      { ...createResult("天气"), isGlobalTag: true, labelName: "天气" },
      {
        qualityMode: true,
        globalTag: true,
        qualityComment: { reason: "天气信息有误", type: "suggestion" },
      },
    );

    expect(container.textContent).toContain("对象批注");
    expect(container.textContent).not.toContain("遮挡程度");
    expect(
      container.querySelector<HTMLTextAreaElement>("textarea")?.value,
    ).toBe("天气信息有误");
    const saveButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "保存",
    );
    saveButton?.click();
    expect(onQualityCommentSave).toHaveBeenCalledTimes(1);
  });
});
