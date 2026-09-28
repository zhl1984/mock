import { describe, expect, it } from "vitest";
import { createObjectName, createObjectUuid } from "./utils";

describe("scenario object helpers", () => {
  it("generates an object UUID", () => {
    expect(createObjectUuid()).toMatch(/^object-|^[0-9a-f-]{36}$/);
  });

  it("uses the next number from matching objects in the active label", () => {
    const objects = [
      { label: "车辆1", labelKey: 1 },
      { label: "车辆8", labelKey: 1 },
      { label: "车辆100", labelKey: 2 },
      { label: "车辆x", labelKey: 1 },
    ];
    expect(createObjectName("车辆", objects, 1)).toBe("车辆9");
    expect(createObjectName("人物", objects, 1)).toBe("人物1");
    expect(createObjectName("A.", [{ label: "A.2", labelKey: 1 }], 1)).toBe(
      "A.3",
    );
  });
});
