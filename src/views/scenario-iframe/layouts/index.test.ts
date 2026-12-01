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
    ["embodied", "qc", "qc"],
    ["embodied", "qc-history", "qc-history"],
    ["embodied", "sample-comment", "modal"],
    ["2d", "label-panel", "label"],
  ] as const)(
    "registers %s/%s for platform %s",
    (scenarioType, layoutId, platformType) => {
      const layout = getScenarioLayout(scenarioType, layoutId);

      expect(layout?.platformType).toBe(platformType);
      expect(layout?.component).toBeDefined();
    },
  );

  it("uses an independent review list and the shared sample dialog", () => {
    expect(getScenarioLayout("embodied", "qc")?.component).not.toBe(
      getScenarioLayout("health", "qc")?.component,
    );
    expect(getScenarioLayout("embodied", "sample-comment")?.component).toBe(
      getScenarioLayout("health", "sample-comment")?.component,
    );
    for (const id of ["qc", "qc-history", "sample-comment"]) {
      expect(getScenarioLayout("embodied", id)?.messageEvents).toEqual(
        getScenarioLayout("health", id)?.messageEvents,
      );
    }
  });
});
