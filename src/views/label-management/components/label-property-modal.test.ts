import { describe, expect, it } from "vitest";

import type { LabelProperty } from "@/api/label";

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
    const property: LabelProperty = {
      id: "p1",
      labelId: "l1",
      name: "等级",
      type: "enum",
      defaultValue: ["high"],
      readonly: true,
      required: false,
      optionsMultiple: true,
      options: [{ label: "高", value: "high" }],
    };
    const form = createPropertyForm(property);
    form.options[0]!.label = "修改";

    expect(property.options?.[0]?.label).toBe("高");
    expect(form.optionsMultiple).toBe(true);
  });

  it("clears defaults and specialized fields when type changes", () => {
    const form = createPropertyForm({
      id: "p1",
      labelId: "l1",
      name: "等级",
      type: "enum",
      defaultValue: "high",
      readonly: false,
      required: false,
      optionsMultiple: true,
      options: [{ label: "高", value: "high" }],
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

  it("builds a label-bound input while preserving enum rows for API normalization", () => {
    const form = createPropertyForm();
    const enumForm = changePropertyType(form, "enum");
    enumForm.options = [{ label: "高", value: "" }];
    enumForm.optionsMultiple = true;

    expect(buildLabelPropertyInput(enumForm, "label-a")).toMatchObject({
      labelId: "label-a",
      type: "enum",
      options: [{ label: "高", value: "" }],
      optionsMultiple: true,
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
