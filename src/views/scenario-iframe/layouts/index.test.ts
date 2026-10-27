import { describe, expect, it } from "vitest";

import { getScenarioLayout } from "./index";

describe("getScenarioLayout", () => {
  it("returns the controlled layout component and platform identity", () => {
    const layout = getScenarioLayout("health", "label-panel");

    expect(layout?.scenarioType).toBe("health");
    expect(layout?.layoutId).toBe("label-panel");
    expect(layout?.platformType).toBe("label");
    expect(layout?.component).toBeDefined();
  });

  it("returns undefined for an unregistered scene or layout", () => {
    expect(getScenarioLayout("unknown", "label-panel")).toBeUndefined();
    expect(getScenarioLayout("health", "unknown")).toBeUndefined();
  });

  it.each([
    ["health", "qc", "qc"],
    ["health", "qc-history", "qc-history"],
    ["2d", "label-panel", "label"],
  ] as const)(
    "registers %s/%s for platform %s",
    (scenarioType, layoutId, platformType) => {
      const layout = getScenarioLayout(scenarioType, layoutId);

      expect(layout?.platformType).toBe(platformType);
      expect(layout?.component).toBeDefined();
    },
  );
});
