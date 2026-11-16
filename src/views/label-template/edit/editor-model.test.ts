import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SaveLabelTemplateInput,
  TemplateLabel,
} from "@/types/label-template";
import {
  changePropertyType,
  changeEnumMultiple,
  copyLabel,
  createLabel,
  createProperty,
  validateTemplate,
} from "./editor-model";
import { LABEL_COLOR_PRESETS } from "./label-colors";

/** 最小有效草稿用于聚焦每条校验规则，避免其他必填字段掩盖目标错误。 */
function draft(): SaveLabelTemplateInput {
  return {
    name: "模板",
    modelMatched: false,
    labels: [{ ...createLabel(false), name: "目标", toolId: "box" }],
    globalLabels: [],
    actionSegments: [],
    mappings: [],
  };
}
const tools = [{ id: "box", name: "矩形" }];

beforeEach(() => {
  // 模拟普通 HTTP 域名：保留随机字节 API，移除仅安全上下文支持的 randomUUID。
  vi.stubGlobal("crypto", {
    getRandomValues: crypto.getRandomValues.bind(crypto),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("模板编辑草稿", () => {
  it("新增自定义标签避开已用预设色，忽略大小写，用尽后允许重复", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const [first, second] = LABEL_COLOR_PRESETS;
    expect(
      createLabel(false, [
        { ...createLabel(true), color: first.color.toUpperCase() },
      ]).color,
    ).toBe(second.color);
    random.mockReturnValue(0.99);
    expect(createLabel(false).color).toBe(LABEL_COLOR_PRESETS.at(-1)?.color);
    random.mockReturnValue(0);
    expect(
      createLabel(
        false,
        LABEL_COLOR_PRESETS.map(({ color }) => ({
          ...createLabel(true),
          color,
        })),
      ).color,
    ).toBe(first.color);
    expect(createLabel(true)).not.toHaveProperty("color");
  });

  it("全局标签不设置工具或默认颜色，自定义仍须选工具且颜色可为空", () => {
    const global = { ...createLabel(true), name: "全局" };
    expect(global).not.toHaveProperty("toolId");
    expect(global).not.toHaveProperty("color");
    expect(copyLabel(global)).not.toHaveProperty("color");
    expect(copyLabel(global)).not.toHaveProperty("toolId");
    const input = draft();
    input.globalLabels = [global];
    expect(validateTemplate(input, tools)).toBeUndefined();
    global.color = "已有颜色";
    expect(validateTemplate(input, tools)).toBeUndefined();
    delete input.labels[0]!.color;
    expect(validateTemplate(input, tools)).toBeUndefined();
    input.labels[0]!.toolId = "";
    expect(validateTemplate(input, tools)).toMatchObject({
      group: "labels",
      field: "tool",
    });
  });

  it("标签跨自定义和全局查重，忽略名称两侧空格并定位后出现的标签", () => {
    const input = draft();
    input.globalLabels = [{ ...createLabel(true), name: "全局" }];
    const repeated = { ...copyLabel(input.labels[0]!), name: " 目标 " };
    input.labels.push(repeated);
    expect(validateTemplate(input, tools)).toMatchObject({
      labelId: repeated.id,
      group: "labels",
      messageKey: "labelTemplate.editor.errors.labelNameDuplicate",
    });
    input.labels.pop();
    const repeatedGlobal = { ...createLabel(true), name: " 目标 " };
    input.globalLabels.push(repeatedGlobal);
    expect(validateTemplate(input, tools)).toMatchObject({
      labelId: repeatedGlobal.id,
      group: "globalLabels",
      messageKey: "labelTemplate.editor.errors.labelNameDuplicate",
    });
    input.globalLabels.pop();
    const repeatedAction = { ...createLabel(true), name: "目标" };
    input.actionSegments.push(repeatedAction);
    expect(validateTemplate(input, tools)).toMatchObject({
      labelId: repeatedAction.id,
      group: "actionSegments",
      messageKey: "labelTemplate.editor.errors.labelNameDuplicate",
    });
  });

  it("模板名称限制 50 字，保存至少需要一个标签", () => {
    const input = draft();
    input.name = "名".repeat(50);
    expect(validateTemplate(input, tools)).toBeUndefined();
    input.name += "名";
    expect(validateTemplate(input, tools)?.messageKey).toContain("nameTooLong");
    input.name = "模板";
    input.labels = [];
    expect(validateTemplate(input, tools)?.messageKey).toContain(
      "labelsRequired",
    );
    input.globalLabels = [{ ...createLabel(true), name: "全局" }];
    expect(validateTemplate(input, tools)).toBeUndefined();
    input.globalLabels = [];
    input.actionSegments = [{ ...createLabel(true), name: "定位商品" }];
    expect(validateTemplate(input, tools)).toBeUndefined();
  });

  it("开启匹配后允许零选择、部分或全部选择，关闭时也不要求匹配", () => {
    const input = draft();
    input.globalLabels = [{ ...createLabel(true), name: "全局" }];
    input.modelMatched = true;
    expect(validateTemplate(input, tools)).toBeUndefined();
    input.mappings = [{ labelId: input.labels[0]!.id, modelLabelId: "1" }];
    expect(validateTemplate(input, tools)).toBeUndefined();
    input.mappings.push({
      labelId: input.globalLabels[0]!.id,
      modelLabelId: "2",
    });
    expect(validateTemplate(input, tools)).toBeUndefined();
    input.mappings = input.mappings.slice(1);
    expect(validateTemplate(input, tools)).toBeUndefined();
    input.modelMatched = false;
    input.mappings = [];
    expect(validateTemplate(input, tools)).toBeUndefined();
  });

  it("属性只在同标签查重，枚举名称只在同属性查重，允许跨范围同名和枚举同值", () => {
    const input = draft();
    const property = {
      ...changePropertyType(createProperty(), "enum"),
      name: "状态",
      options: [
        { id: "a", name: "运动", value: "same", description: "" },
        { id: "b", name: "静止", value: "same", description: "" },
      ],
    };
    input.labels[0]!.properties = [property];
    const global = { ...copyLabel(input.labels[0]!), name: "全局" };
    input.globalLabels = [global];
    input.labels[0]!.properties.push({ ...createProperty(), name: "状态 " });
    expect(validateTemplate(input, tools)?.messageKey).toBe(
      "labelTemplate.editor.errors.propertyNameDuplicate",
    );
    input.labels[0]!.properties.pop();
    expect(validateTemplate(input, tools)).toBeUndefined();
    property.options[1]!.name = " 运动 ";
    expect(validateTemplate(input, tools)).toMatchObject({
      labelId: input.labels[0]!.id,
      propertyId: property.id,
      field: "options",
      messageKey: "labelTemplate.editor.errors.enumNameDuplicate",
    });
  });

  it("枚举多选切换保留默认项，关闭按选项顺序保留首项，换类型清理多选", () => {
    const property = {
      ...changePropertyType(createProperty(), "enum"),
      options: ["a", "b"].map((id) => ({
        id,
        name: id,
        value: id,
        description: "",
      })),
      defaultValue: "b",
    };
    const multi = changeEnumMultiple(property, true);
    expect(multi.defaultValue).toEqual(["b"]);
    multi.defaultValue = ["b", "a"];
    expect(changeEnumMultiple(multi, false).defaultValue).toBe("a");
    expect(
      changeEnumMultiple({ ...multi, defaultValue: null }, false).defaultValue,
    ).toBeNull();
    expect(changePropertyType(multi, "text")).not.toHaveProperty("multiple");
    expect(changePropertyType(multi, "text").defaultValue).toBeNull();
  });
  it("未选默认时允许枚举同值，选为默认后阻止无法唯一回显的配置", () => {
    const input = draft();
    const property = {
      ...changePropertyType(createProperty(), "enum"),
      name: "状态",
      options: [
        { id: "a", name: "甲", value: "same", description: "" },
        { id: "b", name: "乙", value: "same", description: "" },
      ],
    };
    input.labels[0]!.properties = [property];
    expect(validateTemplate(input, tools)).toBeUndefined();
    property.defaultValue = "a";
    expect(validateTemplate(input, tools)).toMatchObject({
      propertyId: property.id,
      field: "defaultValue",
      messageKey: "labelTemplate.editor.errors.enumDefaultAmbiguous",
    });
    property.options[1]!.value = "different";
    expect(validateTemplate(input, tools)).toBeUndefined();
  });

  it("复制多选枚举重建全部默认 ID，修改副本数组不改变原标签", () => {
    const label = createLabel(false);
    label.properties = [
      {
        ...changePropertyType(createProperty(), "enum"),
        multiple: true,
        options: ["a", "b"].map((id) => ({
          id,
          name: id,
          value: id,
          description: "",
        })),
        defaultValue: ["a", "b"],
      },
    ];
    const copied = copyLabel(label).properties[0]!;
    expect(copied.multiple).toBe(true);
    expect(copied.defaultValue).toEqual(
      copied.options!.map((option) => option.id),
    );
    expect(copied.options!.map((option) => option.id)).not.toEqual(["a", "b"]);
    if (Array.isArray(copied.defaultValue)) copied.defaultValue.pop();
    expect(label.properties[0]!.defaultValue).toEqual(["a", "b"]);
  });
  it("复制标签隔离未知动态配置，换类型清理旧配置扩展", () => {
    const label = createLabel(false);
    label.properties = [
      { ...createProperty(), configExtensions: { custom: { values: [1, 2] } } },
    ];
    const copied = copyLabel(label);
    expect(copied.properties[0]!.configExtensions).toEqual(
      label.properties[0]!.configExtensions,
    );
    expect(copied.properties[0]!.configExtensions).not.toBe(
      label.properties[0]!.configExtensions,
    );
    expect(copied.properties[0]!.configExtensions?.custom).not.toBe(
      label.properties[0]!.configExtensions?.custom,
    );
    expect(
      changePropertyType(copied.properties[0]!, "number"),
    ).not.toHaveProperty("configExtensions");
  });
  it("类型切换清除旧专属配置，保留通用字段", () => {
    const property = {
      ...createProperty(),
      name: "速度",
      required: true,
      readonly: true,
      min: 0,
      max: 10,
      unit: "m",
      defaultValue: 0,
    };
    const changed = changePropertyType(property, "enum");
    expect(changed).toMatchObject({
      id: property.id,
      name: "速度",
      required: true,
      readonly: true,
      type: "enum",
      defaultValue: null,
    });
    // 切到枚举默认提供一条空选项，用户可直接填写；临时 ID 仅用于页面关联。
    expect(changed.options).toEqual([
      { id: expect.any(String), name: "", value: "", description: "" },
    ]);
    expect(changed).not.toHaveProperty("min");
    expect(changed).not.toHaveProperty("unit");
    expect(changePropertyType(changed, "number")).not.toHaveProperty("options");
    expect(createLabel(true)).not.toHaveProperty("toolId");
  });

  it("复制标签生成全部独立 ID 并重新关联枚举默认选项", () => {
    const label: TemplateLabel = {
      ...createLabel(false),
      name: "原标签",
      properties: [
        {
          ...createProperty(),
          type: "enum",
          defaultValue: "option-1",
          options: [
            { id: "option-1", name: "原项", value: "one", description: "" },
          ],
        },
      ],
    };
    const copied = copyLabel(label);
    expect(copied.id).not.toBe(label.id);
    expect(copied.properties[0]!.id).not.toBe(label.properties[0]!.id);
    const option = copied.properties[0]!.options![0]!;
    expect(option.id).not.toBe("option-1");
    expect(copied.properties[0]!.defaultValue).toBe(option.id);
    option.name = "副本修改";
    expect(label.properties[0]!.options![0]!.name).toBe("原项");
  });

  it("遍历全部普通和全局标签并返回准确的首错定位", () => {
    const input = draft();
    const global = {
      ...createLabel(true),
      name: "全局",
      properties: [createProperty()],
    };
    input.globalLabels.push(global);
    expect(validateTemplate(input, tools)).toMatchObject({
      group: "globalLabels",
      labelId: global.id,
      propertyId: global.properties[0]!.id,
      messageKey: "labelTemplate.editor.errors.propertyName",
    });
    input.labels[0]!.toolId = "expired";
    expect(validateTemplate(input, tools)).toMatchObject({
      group: "labels",
      field: "tool",
    });
    input.labels[0]!.color = "red";
    expect(validateTemplate(input, tools)?.field).toBe("color");
    input.name = " ";
    expect(validateTemplate(input, tools)).toEqual({
      field: "name",
      messageKey: "labelTemplate.editor.errors.name",
    });
  });

  it("数值范围保留 0，拒绝非有限数、反向范围和范围外默认值", () => {
    const input = draft();
    const property = changePropertyType(
      { ...createProperty(), name: "数量" },
      "number",
    );
    input.labels[0]!.properties = [property];
    property.min = 0;
    property.max = 0;
    property.defaultValue = 0;
    expect(validateTemplate(input, tools)).toBeUndefined();
    property.defaultValue = null;
    expect(validateTemplate(input, tools)).toBeUndefined();
    property.defaultValue = Infinity;
    expect(validateTemplate(input, tools)?.messageKey).toContain(
      "errors.number",
    );
    property.defaultValue = -1;
    expect(validateTemplate(input, tools)?.messageKey).toContain(
      "errors.defaultRange",
    );
    property.min = 1;
    expect(validateTemplate(input, tools)?.messageKey).toContain(
      "errors.range",
    );
  });

  it("false、空默认值和有效 JSON 可保存，错误 JSON 有明确定位", () => {
    const input = draft();
    input.labels[0]!.properties = [
      {
        ...createProperty(),
        name: "开关",
        type: "boolean",
        defaultValue: false,
      },
      { ...createProperty(), name: "对象", type: "json", defaultValue: null },
    ];
    expect(validateTemplate(input, tools)).toBeUndefined();
    const property = input.labels[0]!.properties[1]!;
    for (const value of ["", "{}", "0", "false", "null"]) {
      property.defaultValue = value;
      expect(validateTemplate(input, tools)).toBeUndefined();
    }
    property.defaultValue = "{";
    expect(validateTemplate(input, tools)).toMatchObject({
      propertyId: property.id,
      field: "defaultValue",
      messageKey: "labelTemplate.editor.errors.json",
    });
  });
});
