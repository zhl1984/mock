import { describe, expect, it } from "vitest";

import type { LabelAttribute } from "@/api/label";

import {
  buildLabelPropertyInput,
  changePropertyType,
  createPropertyForm,
  normalizeEnumDefaultValue,
} from "./label-property-modal";

describe("label property modal helpers", () => {
  it("creates an empty text form", () => {
    expect(createPropertyForm()).toMatchObject({
      type: "text",
      defaultValue: undefined,
      readonly: false,
      required: false,
      options: [],
      optionsMultiple: false,
    });
  });

  it("hydrates editable property values without sharing enum options", () => {
    const property: LabelAttribute = {
      id: 1,
      attributeName: "等级",
      attributeDescription: null,
      config: {
        valueType: "ENUM",
        defaultValue: ["high"],
        readOnly: true,
        required: false,
        constraint: { options: ["high"] },
      },
      sortOrder: 1,
      toolBindings: [],
    };
    const form = createPropertyForm(property);
    form.options[0]!.label = "修改";

    expect(property.config.constraint.options).toEqual(["high"]);
    expect(form.optionsMultiple).toBe(true);
  });

  it("clears defaults and specialized fields when type changes", () => {
    const form = createPropertyForm({
      id: 1,
      attributeName: "等级",
      attributeDescription: null,
      config: {
        valueType: "ENUM",
        defaultValue: "high",
        readOnly: false,
        required: false,
        constraint: { options: ["high"] },
      },
      sortOrder: 1,
      toolBindings: [],
    });

    const numberForm = changePropertyType(form, "number");

    expect(numberForm).toMatchObject({
      type: "number",
      defaultValue: undefined,
      min: undefined,
      max: undefined,
      unit: "",
      options: [],
      optionsMultiple: false,
    });
  });

  it("creates a json form with only the required flag", () => {
    const jsonForm = changePropertyType(createPropertyForm(), "json");

    expect(jsonForm).toMatchObject({
      type: "json",
      defaultValue: undefined,
      unit: "",
      readonly: false,
      required: false,
      options: [],
      optionsMultiple: false,
    });
  });

  it("builds the documented nested attribute input", () => {
    const form = createPropertyForm();
    const enumForm = changePropertyType(form, "enum");
    enumForm.options = [{ label: "高", value: "high" }];
    enumForm.optionsMultiple = true;

    expect(buildLabelPropertyInput(enumForm)).toMatchObject({
      attributeName: "",
      config: {
        valueType: "ENUM",
        defaultValue: null,
        readOnly: false,
        required: false,
        constraint: { options: ["high"] },
      },
    });
  });

  it("starts enum forms with one empty option and keeps only valid defaults", () => {
    const form = createPropertyForm();
    const enumForm = changePropertyType(form, "enum");
    expect(enumForm.options).toEqual([
      { label: "", value: "", description: "" },
    ]);

    enumForm.options = [
      { label: "高", value: "high" },
      { label: "", value: "" },
    ];
    expect(
      normalizeEnumDefaultValue(["high", "missing"], enumForm.options, true),
    ).toEqual(["high"]);
  });
});
