import { describe, expect, it } from "vitest";
import { useMockFileStorage } from "@/test/mock-file-storage";
import {
  createDefaultLabelAttribute,
  getLabelTemplateEditorData,
  parseLabelTemplateEditorJson,
  saveLabelTemplateEditorData,
  type LabelModelMatch,
} from "./editor-model";
import {
  hasDuplicateAttributeMatches,
  normalizeAttributeMatches,
  reconcileAttributeMatches,
} from "./model-mappings";

useMockFileStorage();

/** 构造与用户配置一致的枚举属性，中文名称与模型输出枚举值独立。 */
async function fixture() {
  const data = await getLabelTemplateEditorData("0001");
  const label = data.labels[0]!;
  label.attributes = [
    {
      ...createDefaultLabelAttribute("paint"),
      displayName: "车身颜色",
      type: "enum",
      children: [
        {
          id: "warm",
          displayName: "红",
          exportName: "warm",
          value: "1",
          description: "",
          isDefault: false,
        },
        {
          id: "cool",
          displayName: "蓝",
          exportName: "cool",
          value: "2",
          description: "",
          isDefault: false,
        },
      ],
    },
  ];
  const match: LabelModelMatch = {
    labelId: label.id,
    modelLabel: "car",
    attributeMatches: [
      {
        attributeId: "paint",
        modelAttribute: "color",
        enumMatches: [
          { optionId: "warm", modelValue: "red" },
          { optionId: "cool", modelValue: "blue" },
        ],
      },
    ],
  };
  data.modelLabelMatches = [match];
  data.modelMatchingEnabled = true;
  return { data, label, match };
}

describe("模型属性及枚举关系", () => {
  it("完整三级配置保存、重新读取及JSON解析均保留，关闭能力也不丢失", async () => {
    const { data } = await fixture();
    await saveLabelTemplateEditorData("0001", data);
    expect(
      (await getLabelTemplateEditorData("0001")).modelLabelMatches,
    ).toEqual(data.modelLabelMatches);
    expect(
      parseLabelTemplateEditorJson(JSON.stringify(data))?.modelLabelMatches,
    ).toEqual(data.modelLabelMatches);
    data.modelMatchingEnabled = false;
    await saveLabelTemplateEditorData("0001", data);
    expect(
      (await getLabelTemplateEditorData("0001")).modelLabelMatches,
    ).toEqual(data.modelLabelMatches);
  });

  it("标签、属性及枚举改名或修改导出值时按ID保持关系，删除枚举仅移除对应项", async () => {
    const { label, match } = await fixture();
    label.displayName = "新车";
    label.attributes[0]!.displayName = "新颜色";
    label.attributes[0]!.children[0]!.value = "new-value";
    expect(reconcileAttributeMatches(label, match)).toEqual(
      match.attributeMatches,
    );
    label.attributes[0]!.children.splice(1, 1);
    expect(reconcileAttributeMatches(label, match)[0]!.enumMatches).toEqual([
      { optionId: "warm", modelValue: "red" },
    ]);
  });

  it("更改属性类型、删除属性或清空模型标签时清除不再有效的下级关系", async () => {
    const { label, match } = await fixture();
    expect(
      reconcileAttributeMatches(label, { ...match, modelLabel: undefined }),
    ).toEqual([]);
    label.attributes[0]!.type = "text";
    expect(reconcileAttributeMatches(label, match)).toEqual([]);
    label.attributes = [];
    expect(reconcileAttributeMatches(label, match)).toEqual([]);
  });

  it("允许部分映射及跨标签复用属性，但拒绝本层重复来源和目标", async () => {
    const { match } = await fixture();
    expect(
      hasDuplicateAttributeMatches([
        match,
        { ...match, labelId: "bus", modelLabel: "bus" },
      ]),
    ).toBe(false);
    expect(
      hasDuplicateAttributeMatches([
        {
          ...match,
          attributeMatches: [
            ...match.attributeMatches!,
            { attributeId: "paint-2", modelAttribute: "color" },
          ],
        },
      ]),
    ).toBe(true);
    expect(
      hasDuplicateAttributeMatches([
        {
          ...match,
          attributeMatches: [
            {
              attributeId: "paint",
              modelAttribute: "color",
              enumMatches: [
                { optionId: "warm", modelValue: "red" },
                { optionId: "cool", modelValue: "red" },
              ],
            },
          ],
        },
      ]),
    ).toBe(true);
    expect(
      hasDuplicateAttributeMatches([{ labelId: "car", modelLabel: "car" }]),
    ).toBe(false);
  });

  it("兼容缺失新字段的旧模板，并安全忽略结构损坏的新关系", async () => {
    expect(
      normalizeAttributeMatches([
        null,
        { attributeId: 1 },
        {
          attributeId: "paint",
          modelAttribute: "color",
          enumMatches: [null, { optionId: "warm", modelValue: "red" }],
        },
      ]),
    ).toEqual([
      {
        attributeId: "paint",
        modelAttribute: "color",
        enumMatches: [{ optionId: "warm", modelValue: "red" }],
      },
    ]);
    const { data } = await fixture();
    data.modelLabelMatches = [{ labelId: "car", modelLabel: "car" }];
    expect(
      parseLabelTemplateEditorJson(JSON.stringify(data))?.modelLabelMatches,
    ).toEqual(data.modelLabelMatches);
  });
});
