import { describe, expect, it } from "vitest";

import {
  createCopyScenarioDraft,
  createScenarioDraft,
  validateScenarioDraft,
} from "./scenario-form";

describe("scenario form", () => {
  it("creates empty and copied drafts", () => {
    expect(createScenarioDraft().labelingType).toBe("Lung CT annotation");
    const copy = createCopyScenarioDraft({
      id: 1,
      name: "场景",
      labelingType: "Lung CT annotation",
      description: "",
      labelList: [{ id: 1, name: "结节", labelType: "manual" }],
      ruleList: [{ id: 1, enabled: true }],
      qualityId: "quality-plan-001",
      projectList: [{ id: 1, name: "项目" }],
    });
    expect(copy.name).toBe("场景 - 副本");
    expect(copy.projectList).toEqual([]);
  });

  it("validates required values", () => {
    expect(validateScenarioDraft(createScenarioDraft())).toContain("labels");
  });
});
