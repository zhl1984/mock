import { describe, expect, it } from "vitest";

import type { AnnotationTool, LabelToolAssociation } from "@/stores/label-tool";

import {
  createToolAssociationDraft,
  syncSelectedToolAssociations,
} from "./label-tool-association";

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

const saved: LabelToolAssociation[] = [
  {
    toolValue: "bbox",
    properties: [
      { code: "region", propertyId: "prop-region" },
      { code: "obsolete", propertyId: "prop-old" },
    ],
  },
];

describe("label tool association helpers", () => {
  it("builds every fixed property and restores saved property ids", () => {
    expect(createToolAssociationDraft(tools, saved)).toEqual([
      {
        toolValue: "bbox",
        properties: [
          { code: "region", propertyId: "prop-region" },
          { code: "long_diameter", propertyId: null },
          { code: "short_diameter", propertyId: null },
        ],
      },
    ]);
  });

  it("removes deselected tools and restores a reselected tool", () => {
    expect(syncSelectedToolAssociations(tools, saved, [])).toEqual([]);

    const restored = syncSelectedToolAssociations(tools, saved, [
      "bbox",
      "mask",
    ]);

    expect(restored.map((item) => item.toolValue)).toEqual(["bbox", "mask"]);
    expect(
      restored[1]?.properties.every((item) => item.propertyId === null),
    ).toBe(true);
  });
});
