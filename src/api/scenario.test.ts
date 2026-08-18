import { describe, expect, it } from "vitest";

import {
  createScenarioApi,
  deleteScenarioApi,
  getScenarioDetailApi,
  getScenarioListApi,
  updateScenarioApi,
  type ScenarioInput,
} from "@/api/scenario";

const input: ScenarioInput = {
  name: "测试场景",
  labelingType: "Lung CT annotation",
  description: "说明",
  labelList: [{ id: 1, name: "结节", labelType: "manual" }],
  ruleList: [{ id: 1, enabled: false }],
  qualityId: "quality-plan-001",
  projectList: [],
};

describe("scenario api", () => {
  it("provides an initially referenced scenario for permission-state display", async () => {
    const scenarios = await getScenarioListApi();
    const referencedScenario = scenarios.find(
      (scenario) => scenario.projectList.length > 0,
    );

    expect(referencedScenario?.projectList).toEqual([
      { id: 1, name: "肺部 CT 标注项目" },
    ]);
  });

  it("creates, reads and updates isolated scenario records", async () => {
    const created = await createScenarioApi(input);
    created.labelList[0]!.name = "被修改";
    expect((await getScenarioDetailApi(created.id)).labelList[0]?.name).toBe(
      "结节",
    );

    const updated = await updateScenarioApi(created.id, {
      ...input,
      name: "更新场景",
    });
    expect(updated.name).toBe("更新场景");
    expect(
      (await getScenarioListApi()).some((item) => item.id === created.id),
    ).toBe(true);
  });

  it("deletes unreferenced scenarios and protects referenced scenarios", async () => {
    const deletable = await createScenarioApi(input);
    await deleteScenarioApi(deletable.id);
    await expect(getScenarioDetailApi(deletable.id)).rejects.toThrow(
      "Scenario not found",
    );

    const referenced = await createScenarioApi({
      ...input,
      name: "已引用场景",
      projectList: [{ id: 1, name: "项目" }],
    });
    await expect(
      updateScenarioApi(referenced.id, { ...input, name: "不允许更新" }),
    ).rejects.toThrow("Scenario is referenced");
    await expect(deleteScenarioApi(referenced.id)).rejects.toThrow(
      "Scenario is referenced",
    );
  });
});
