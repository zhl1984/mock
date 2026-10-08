import { beforeEach, describe, expect, it } from "vitest";

import { getLabelTemplateEditorData } from "./editor-model";

beforeEach(() => sessionStorage.clear());

describe("label template editor model", () => {
  it("将旧版单选属性迁移为枚举，并复用原子级选项", () => {
    sessionStorage.setItem(
      "label-template-editor:legacy",
      JSON.stringify({
        name: "旧模版",
        labels: [],
        globalLabels: [
          {
            id: "global-1",
            displayName: "车头",
            exportName: "headstock",
            color: "#13a987",
            attributes: [
              {
                id: "attribute-1",
                displayName: "是否车头",
                exportName: "is_headstock",
                type: "single",
                children: [
                  {
                    id: "yes",
                    displayName: "是",
                    exportName: "yes",
                    isDefault: true,
                  },
                ],
              },
            ],
            keypointAttributes: [],
            constraintMode: "range",
            constraints: {
              length: ["", ""],
              width: ["", ""],
              area: ["", ""],
              points: ["", ""],
            },
          },
        ],
        modelMatchingEnabled: false,
        modelLabelMatches: [],
      }),
    );

    const attribute =
      getLabelTemplateEditorData("legacy").globalLabels[0]!.attributes[0]!;
    expect(attribute.type).toBe("enum");
    expect(attribute.optionsMultiple).toBe(false);
    expect(attribute.children[0]).toMatchObject({
      displayName: "是",
      value: "yes",
      description: "",
      isDefault: true,
    });
  });

  it("将旧版多选和输入类型分别迁移为枚举多选和文本", () => {
    const createAttribute = (type: "multiple" | "input") => ({
      id: type,
      displayName: type,
      exportName: type,
      type,
      children: [],
    });
    sessionStorage.setItem(
      "label-template-editor:legacy-types",
      JSON.stringify({
        name: "旧模版",
        labels: [
          {
            id: "label-1",
            displayName: "目标",
            exportName: "target",
            color: "#1677ff",
            tool: "rectangle",
            attributes: [createAttribute("multiple"), createAttribute("input")],
            keypointAttributes: [],
            constraintMode: "range",
            constraints: {
              length: ["", ""],
              width: ["", ""],
              area: ["", ""],
              points: ["", ""],
            },
          },
        ],
        globalLabels: [],
        modelMatchingEnabled: false,
        modelLabelMatches: [],
      }),
    );

    const [multiple, input] =
      getLabelTemplateEditorData("legacy-types").labels[0]!.attributes;
    expect(multiple).toMatchObject({ type: "enum", optionsMultiple: true });
    expect(input).toMatchObject({ type: "text", optionsMultiple: false });
  });
});
