import { describe, expect, it } from "vitest";

import {
  buildLabelPropertyInput,
  changePropertyType,
  createPropertyForm,
  type LabelPropertyForm,
} from "./label-property-modal";

describe("label property modal conversion", () => {
  it("round-trips the six supported property types", () => {
    const cases = [
      { formType: "number", apiType: "NUMBER" },
      { formType: "text", apiType: "TEXT" },
      { formType: "date", apiType: "DATE" },
      { formType: "boolean", apiType: "BOOLEAN" },
      { formType: "enum", apiType: "ENUM" },
      { formType: "json", apiType: "JSON" },
    ] as const;

    cases.forEach(({ apiType, formType }, index) => {
      const form = createPropertyForm({
        id: index + 1,
        attributeName: formType,
        attributeDescription: null,
        sortOrder: index,
        toolBindings: [],
        config: {
          valueType: apiType,
          defaultValue: null,
          readOnly: false,
          required: false,
          constraint: {},
        },
      });

      expect(form.type).toBe(formType);
      expect(buildLabelPropertyInput(form).config.valueType).toBe(apiType);
    });
  });

  it("filters fields that do not belong to the selected type", () => {
    const numberForm: LabelPropertyForm = {
      type: "number",
      name: "长径",
      description: "",
      defaultValue: 12,
      min: 0,
      max: 50,
      unit: "mm",
      readonly: true,
      required: true,
      options: [],
      optionsMultiple: false,
    };

    expect(buildLabelPropertyInput(numberForm)).toEqual({
      attributeName: "长径",
      attributeDescription: null,
      config: {
        valueType: "NUMBER",
        defaultValue: 12,
        readOnly: true,
        required: true,
        constraint: { min: 0, max: 50, unit: "mm" },
      },
    });

    expect(
      buildLabelPropertyInput(changePropertyType(numberForm, "json")),
    ).toEqual({
      attributeName: "长径",
      attributeDescription: null,
      config: {
        valueType: "JSON",
        defaultValue: null,
        readOnly: false,
        required: true,
        constraint: {},
      },
    });
  });

  it("uses an array default to represent enum multi-select without an API flag", () => {
    const enumForm: LabelPropertyForm = {
      type: "enum",
      name: "分级",
      description: "",
      defaultValue: ["high"],
      unit: "",
      readonly: false,
      required: false,
      optionsMultiple: true,
      options: [
        { value: "high", label: "高风险", description: "" },
        { value: "", label: "", description: "" },
      ],
    };

    const input = buildLabelPropertyInput(enumForm);
    expect(input.config.defaultValue).toEqual(["high"]);
    expect(input.config.constraint.options).toEqual([
      { value: "high", label: "高风险", description: "" },
    ]);
    expect(input.config).not.toHaveProperty("optionsMultiple");
  });
});
