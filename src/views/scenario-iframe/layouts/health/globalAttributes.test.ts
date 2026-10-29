import { describe, expect, it } from "vitest";

import type { ScenarioLabelPanelObject } from "../../type";
import { applyGlobalLabelAttributes } from "./globalAttributes";

const objects: ScenarioLabelPanelObject[] = [
  {
    id: "global-69",
    label: "小轿车",
    annotations: [],
    form: {},
    labelKey: -1,
  },
];

describe("applyGlobalLabelAttributes", () => {
  it("writes query values onto global objects before the panel mounts", () => {
    expect(
      applyGlobalLabelAttributes(objects, [
        { labelId: 69, name: "小轿车", labelAttributes: { "51": "回显" } },
      ])[0]?.form,
    ).toEqual({ "51": "回显" });
    expect(applyGlobalLabelAttributes(objects, null)).toBe(objects);
  });
});
