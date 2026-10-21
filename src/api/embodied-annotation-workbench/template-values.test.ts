import { describe, expect, it } from "vitest";
import type {
  WorkbenchAttribute,
  WorkbenchLabel,
  WorkbenchTemplate,
} from "./template";
import {
  getAttributeDefaults,
  validateTemplateAttributes,
  validateEpisodeTemplate,
} from "./template-values";
import { embodiedEpisodeMock } from "./seed";

/** 构造与现有编辑器一致的属性，测试仅覆盖业务差异。 */
function attribute(
  id: string,
  patch: Partial<WorkbenchAttribute> = {},
): WorkbenchAttribute {
  return {
    id,
    displayName: id,
    exportName: id,
    type: "text",
    unit: "",
    readonly: false,
    required: false,
    optionsMultiple: false,
    children: [],
    ...patch,
  };
}
/** 不内置默认值，防止测试掩盖未配置属性被自动填写的问题。 */
function label(attributes: WorkbenchAttribute[]): WorkbenchLabel {
  return {
    id: "product",
    displayName: "商品",
    exportName: "product",
    color: "#1677ff",
    attributes,
    keypointAttributes: [],
    constraintMode: "range",
    constraints: {
      length: ["", ""],
      width: ["", ""],
      area: ["", ""],
      points: ["", ""],
    },
  };
}

describe("模板属性", () => {
  it("仅返回显式配置默认值，保留 false、0、枚举默认项", () => {
    const value = label([
      attribute("empty"),
      attribute("zero", { type: "number", defaultValue: 0 }),
      attribute("false", { type: "boolean", defaultValue: false }),
      attribute("enum", {
        type: "enum",
        optionsMultiple: true,
        children: [
          {
            id: "a",
            displayName: "A",
            exportName: "a",
            value: "a",
            description: "",
            isDefault: true,
          },
        ],
      }),
    ]);
    expect(getAttributeDefaults(value)).toEqual({
      zero: 0,
      false: false,
      enum: ["a"],
    });
  });
  it("可选空值不报错，必填 false 和零有效，填写后按类型与范围校验", () => {
    const value = label([
      attribute("optional", { type: "number" }),
      attribute("count", { type: "number", required: true, min: 0, max: 10 }),
      attribute("flag", { type: "boolean", required: true }),
      attribute("text", { required: true }),
    ]);
    expect(
      validateTemplateAttributes(value, { count: 0, flag: false, text: "ok" }),
    ).toEqual([]);
    expect(
      validateTemplateAttributes(value, {
        count: 11,
        flag: "false",
        text: " ",
      }).map((issue) => issue.field),
    ).toEqual(["attribute:count", "attribute:flag", "attribute:text"]);
  });
  it("校验枚举单多选、日期、JSON 以及有限数字", () => {
    const choices = [
      {
        id: "a",
        displayName: "A",
        exportName: "a",
        value: "a",
        description: "",
        isDefault: false,
      },
    ];
    const value = label([
      attribute("one", { type: "enum", children: choices }),
      attribute("many", {
        type: "enum",
        children: choices,
        optionsMultiple: true,
      }),
      attribute("date", { type: "date" }),
      attribute("json", { type: "json" }),
      attribute("number", { type: "number" }),
    ]);
    expect(
      validateTemplateAttributes(value, {
        one: "a",
        many: ["a"],
        date: "2026-10-21",
        json: { nested: [false, 0, null] },
        number: 2,
      }),
    ).toEqual([]);
    expect(
      validateTemplateAttributes(value, {
        one: ["a"],
        many: ["bad"],
        date: "2026-02-30",
        json: { nested: Infinity },
        number: NaN,
      }).map((issue) => issue.field),
    ).toEqual([
      "attribute:one",
      "attribute:many",
      "attribute:date",
      "attribute:json",
      "attribute:number",
    ]);
  });
  it("对象及整段必填属性可定位，多个目标引用有效，未知类别和引用阻断", () => {
    const object = label([attribute("condition", { required: true })]);
    const global = {
      ...label([attribute("scene", { required: true })]),
      id: "environment",
    };
    const template: WorkbenchTemplate = {
      name: "模板",
      labels: [object],
      globalLabels: [global],
      modelMatchingEnabled: false,
      modelLabelMatches: [],
    };
    const value = structuredClone(embodiedEpisodeMock);
    value.targets[0]!.labelId = "product";
    const issues = validateEpisodeTemplate(value, template);
    expect(issues).toContainEqual(
      expect.objectContaining({
        targetId: value.targets[0]!.id,
        field: "attribute:condition",
      }),
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ field: "global:environment:attribute:scene" }),
    );
    value.targets[0]!.attributes = { condition: "完整" };
    value.globalAttributes = { environment: { scene: "零售" } };
    expect(validateEpisodeTemplate(value, template)).toEqual([]);
    value.targets[0]!.labelId = "deleted";
    value.actions[0]!.targetIds.push("missing");
    expect(validateEpisodeTemplate(value, template)).toContainEqual(
      expect.objectContaining({
        actionId: value.actions[0]!.id,
        targetId: "missing",
        field: "targetIds",
      }),
    );
    expect(validateEpisodeTemplate(value, template)).toContainEqual(
      expect.objectContaining({
        targetId: value.targets[0]!.id,
        field: "labelId",
      }),
    );
  });
  it("同片段允许引用多个对象，但不允许重复目标身份", () => {
    const template: WorkbenchTemplate = {
      name: "模板",
      labels: [label([])],
      globalLabels: [],
      modelMatchingEnabled: false,
      modelLabelMatches: [],
    };
    const value = structuredClone(embodiedEpisodeMock);
    value.targets[0]!.labelId = "product";
    value.targets.push({
      ...structuredClone(value.targets[0]!),
      id: "second-target",
    });
    value.actions[0]!.targetIds.push("second-target");
    expect(validateEpisodeTemplate(value, template)).toEqual([]);
    value.targets[1]!.id = value.targets[0]!.id;
    expect(validateEpisodeTemplate(value, template)).toContainEqual(
      expect.objectContaining({
        targetId: value.targets[0]!.id,
        field: "id",
        level: "error",
      }),
    );
  });
  it("解除关联后保留对象身份，未关联及已跳过片段的对象不校验类别和属性", () => {
    const template: WorkbenchTemplate = {
      name: "模板",
      labels: [label([attribute("condition", { required: true })])],
      globalLabels: [],
      modelMatchingEnabled: false,
      modelLabelMatches: [],
    };
    const value = structuredClone(embodiedEpisodeMock);
    value.targets[0]!.labelId = "product";
    value.actions.forEach((action) => {
      action.targetIds = [];
    });
    expect(validateEpisodeTemplate(value, template)).toEqual([]);
    value.targets[0]!.labelId = "deleted";
    value.actions[0]!.targetIds = [value.targets[0]!.id];
    value.actions[0]!.status = "已跳过";
    expect(validateEpisodeTemplate(value, template)).toEqual([]);
    value.actions[0]!.status = "已完成";
    expect(validateEpisodeTemplate(value, template)).toContainEqual(
      expect.objectContaining({
        targetId: value.targets[0]!.id,
        field: "labelId",
      }),
    );
    value.targets[0]!.labelId = "product";
    expect(validateEpisodeTemplate(value, template)).toContainEqual(
      expect.objectContaining({
        targetId: value.targets[0]!.id,
        field: "attribute:condition",
      }),
    );
  });
});
