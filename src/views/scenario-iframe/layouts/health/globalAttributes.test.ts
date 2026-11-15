import { describe, expect, it } from "vitest";

import type { ScenarioLabelPanelObject } from "../../type";
import {
  applyGlobalAttributeChange,
  applyGlobalLabelAttributes,
  toCollectedGlobalLabelAttributes,
} from "./globalAttributes";

const objects: ScenarioLabelPanelObject[] = [
  {
    id: "global-69",
    businessLabelId: 69,
    label: "小轿车",
    annotations: [],
    form: {},
    labelKey: -1,
  },
];

describe("applyGlobalLabelAttributes", () => {
  it("writes query values onto global objects before the panel mounts", () => {
    const [object] = applyGlobalLabelAttributes(objects, [
      {
        id: 1,
        labelId: 69,
        name: "小轿车",
        labelAttributes: { "51": "回显", "12": 1 },
      },
    ]);
    expect(object?.form).toEqual({ "51": "回显", "12": 1 });
    expect(object?.backendId).toBe(1);
    expect(applyGlobalLabelAttributes(objects, null)).toBe(objects);
  });
});

describe("toCollectedGlobalLabelAttributes", () => {
  it("keeps the saved id and omits it before the first save", () => {
    const changed = applyGlobalAttributeChange(objects, {
      objectId: "global-69",
      values: { "10": "abc" },
    });
    expect(toCollectedGlobalLabelAttributes(changed)).toEqual([
      {
        name: "小轿车",
        labelId: 69,
        labelAttributes: { "10": "abc" },
      },
    ]);
    expect(
      toCollectedGlobalLabelAttributes(
        applyGlobalLabelAttributes(objects, [
          { id: 1, labelId: 69, name: "主题", labelAttributes: { "12": 1 } },
        ]),
      ),
    ).toEqual([
      {
        id: 1,
        name: "小轿车",
        labelId: 69,
        labelAttributes: { "12": 1 },
      },
    ]);
  });

  it("ignores canvas object edits", () => {
    expect(
      applyGlobalAttributeChange(objects, {
        objectId: "annotation-1",
        values: { "10": "abc" },
      }),
    ).toBe(objects);
  });
});
