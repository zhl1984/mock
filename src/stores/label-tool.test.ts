import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import {
  type LabelToolAssociation,
  useLabelToolStore,
} from "@/stores/label-tool";

const bboxAssociations: LabelToolAssociation[] = [
  {
    toolValue: "bbox",
    properties: [
      { code: "region", propertyId: "prop-region" },
      { code: "long_diameter", propertyId: null },
      { code: "short_diameter", propertyId: null },
    ],
  },
];

beforeEach(() => {
  setActivePinia(createPinia());
});

describe("useLabelToolStore", () => {
  it("provides the five fixed annotation tools", () => {
    const store = useLabelToolStore();

    expect(store.tools.map((tool) => tool.value)).toEqual([
      "bbox",
      "mask",
      "recist",
      "measure",
      "lung_segmentation",
    ]);
    expect(store.tools[0]?.properties.map((item) => item.code)).toEqual([
      "region",
      "long_diameter",
      "short_diameter",
    ]);
  });

  it("stores multiple tools including null property associations", () => {
    const store = useLabelToolStore();

    store.setAssociations("label-a", bboxAssociations);

    expect(
      store.getAssociations("label-a")[0]?.properties[1]?.propertyId,
    ).toBeNull();
  });

  it("isolates nested copies and supports an empty selection", () => {
    const store = useLabelToolStore();
    store.setAssociations("label-a", bboxAssociations);
    const result = store.getAssociations("label-a");

    result[0]!.properties[0]!.propertyId = "changed";
    expect(store.getAssociations("label-a")).toEqual(bboxAssociations);

    store.setAssociations("label-a", []);
    expect(store.getAssociations("label-a")).toEqual([]);
  });

  it("refreshes the mock definitions and clears saved associations", async () => {
    const store = useLabelToolStore();
    store.setAssociations("label-a", bboxAssociations);

    await store.refresh();

    expect(store.tools).toHaveLength(5);
    expect(store.getAssociations("label-a")).toEqual([]);
  });
});
