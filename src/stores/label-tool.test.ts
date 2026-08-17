import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import {
  type LabelPropertyToolAssociation,
  useLabelToolStore,
} from "@/stores/label-tool";

const propertyAssociations: LabelPropertyToolAssociation[] = [
  { toolValue: "bbox", toolPropertyCode: "long_diameter" },
  { toolValue: "mask", toolPropertyCode: "volume" },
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

  it("stores multiple tool associations under one label property", () => {
    const store = useLabelToolStore();

    store.setPropertyAssociations("prop-size", propertyAssociations);

    expect(store.getPropertyAssociations("prop-size")).toEqual(
      propertyAssociations,
    );
  });

  it("returns defensive copies for saved property associations", () => {
    const store = useLabelToolStore();
    const input = propertyAssociations.map((association) => ({
      ...association,
    }));

    store.setPropertyAssociations("prop-size", input);
    input[0]!.toolPropertyCode = "changed-before-read";
    const result = store.getPropertyAssociations("prop-size");

    result[0]!.toolPropertyCode = "changed-after-read";
    expect(store.getPropertyAssociations("prop-size")).toEqual([
      { toolValue: "bbox", toolPropertyCode: "long_diameter" },
      { toolValue: "mask", toolPropertyCode: "volume" },
    ]);
  });

  it("returns an empty selection when a property has no associations", () => {
    const store = useLabelToolStore();

    expect(store.getPropertyAssociations("prop-empty")).toEqual([]);
  });

  it("refreshes the mock definitions and clears saved associations", async () => {
    const store = useLabelToolStore();
    store.setPropertyAssociations("prop-size", propertyAssociations);
    store.tools[0] = {
      value: "changed-tool",
      name: "changed-name",
      description: "changed-description",
      properties: [{ code: "changed-property", name: "changed-property" }],
    };

    await store.refresh();

    expect(store.tools).toEqual([
      {
        value: "bbox",
        name: "labelManagement.tools.definitions.bbox.name",
        description: "labelManagement.tools.definitions.bbox.description",
        properties: [
          { code: "region", name: "labelManagement.tools.properties.region" },
          {
            code: "long_diameter",
            name: "labelManagement.tools.properties.longDiameter",
          },
          {
            code: "short_diameter",
            name: "labelManagement.tools.properties.shortDiameter",
          },
        ],
      },
      {
        value: "mask",
        name: "labelManagement.tools.definitions.mask.name",
        description: "labelManagement.tools.definitions.mask.description",
        properties: [
          { code: "outline", name: "labelManagement.tools.properties.outline" },
          { code: "volume", name: "labelManagement.tools.properties.volume" },
          {
            code: "segmentation",
            name: "labelManagement.tools.properties.segmentation",
          },
        ],
      },
      {
        value: "recist",
        name: "labelManagement.tools.definitions.recist.name",
        description: "labelManagement.tools.definitions.recist.description",
        properties: [
          {
            code: "long_line",
            name: "labelManagement.tools.properties.longLine",
          },
          {
            code: "short_line",
            name: "labelManagement.tools.properties.shortLine",
          },
        ],
      },
      {
        value: "measure",
        name: "labelManagement.tools.definitions.measure.name",
        description: "labelManagement.tools.definitions.measure.description",
        properties: [
          {
            code: "distance",
            name: "labelManagement.tools.properties.distance",
          },
        ],
      },
      {
        value: "lung_segmentation",
        name: "labelManagement.tools.definitions.lungSegmentation.name",
        description:
          "labelManagement.tools.definitions.lungSegmentation.description",
        properties: [
          {
            code: "segment_name",
            name: "labelManagement.tools.properties.segmentName",
          },
          { code: "lobe", name: "labelManagement.tools.properties.lobe" },
        ],
      },
    ]);
    expect(store.getPropertyAssociations("prop-size")).toEqual([]);
  });
});
