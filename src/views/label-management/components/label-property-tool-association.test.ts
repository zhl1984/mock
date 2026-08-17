import { describe, expect, it } from "vitest";

import type {
  AnnotationTool,
  LabelPropertyToolAssociation,
} from "@/stores/label-tool";

import {
  createPropertyToolDraft,
  normalizePropertyToolAssociations,
  updatePropertyToolChecked,
  updatePropertyToolCode,
} from "./label-property-tool-association";

const tools: AnnotationTool[] = [
  {
    value: "bbox",
    name: "BBox",
    description: "矩形框",
    properties: [
      { code: "region", name: "目标区域" },
      { code: "long_diameter", name: "长径" },
      { code: "short_diameter", name: "短径" },
    ],
  },
  {
    value: "mask",
    name: "Mask",
    description: "掩膜",
    properties: [{ code: "outline", name: "轮廓" }],
  },
];

describe("label property tool association helpers", () => {
  it("creates one draft row per tool and restores valid associations", () => {
    const saved: LabelPropertyToolAssociation[] = [
      { toolValue: "bbox", toolPropertyCode: "long_diameter" },
      { toolValue: "mask", toolPropertyCode: "obsolete" },
      { toolValue: "obsolete", toolPropertyCode: "value" },
    ];

    expect(createPropertyToolDraft(tools, saved)).toEqual([
      {
        toolValue: "bbox",
        checked: true,
        toolPropertyCode: "long_diameter",
      },
      { toolValue: "mask", checked: false, toolPropertyCode: undefined },
    ]);
  });

  it("updates checked state immutably and clears the code on deselect", () => {
    const draft = createPropertyToolDraft(tools, [
      { toolValue: "bbox", toolPropertyCode: "region" },
    ]);
    const deselected = updatePropertyToolChecked(draft, "bbox", false);
    const selected = updatePropertyToolChecked(deselected, "mask", true);

    expect(deselected).not.toBe(draft);
    expect(deselected[0]).not.toBe(draft[0]);
    expect(deselected[0]).toEqual({
      toolValue: "bbox",
      checked: false,
      toolPropertyCode: undefined,
    });
    expect(selected[1]).toEqual({
      toolValue: "mask",
      checked: true,
      toolPropertyCode: undefined,
    });
  });

  it("updates a tool property code without mutating the source draft", () => {
    const draft = createPropertyToolDraft(tools, []);
    const updated = updatePropertyToolCode(draft, "mask", "outline");

    expect(updated).not.toBe(draft);
    expect(updated[1]).not.toBe(draft[1]);
    expect(draft[1]?.toolPropertyCode).toBeUndefined();
    expect(updated[1]?.toolPropertyCode).toBe("outline");
  });

  it("normalizes valid checked rows in tool order", () => {
    const draft = [
      { toolValue: "mask", checked: true, toolPropertyCode: "outline" },
      { toolValue: "bbox", checked: true, toolPropertyCode: "region" },
      { toolValue: "unknown", checked: true, toolPropertyCode: "value" },
    ];

    expect(normalizePropertyToolAssociations(tools, draft)).toEqual([
      { toolValue: "bbox", toolPropertyCode: "region" },
      { toolValue: "mask", toolPropertyCode: "outline" },
    ]);
  });

  it("drops unchecked, empty and invalid tool property rows", () => {
    expect(
      normalizePropertyToolAssociations(tools, [
        { toolValue: "bbox", checked: false, toolPropertyCode: "region" },
        { toolValue: "mask", checked: true, toolPropertyCode: undefined },
        { toolValue: "bbox", checked: true, toolPropertyCode: "obsolete" },
      ]),
    ).toEqual([]);
  });
});
