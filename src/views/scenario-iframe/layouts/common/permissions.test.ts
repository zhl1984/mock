import { describe, expect, it } from "vitest";
import { getPanelPermissions } from "./permissions";

describe("公共面板权限", () => {
  for (const taskMode of ["ANNOTATION", "QUALITY", "REWORK", "READONLY"]) {
    for (const itemMode of ["0", "1"]) {
      it(taskMode + " itemMode=" + itemMode, () => {
        const result = getPanelPermissions({
          params: { scenarioType: "health" },
          query: { taskMode, itemMode, mode: "annotation" },
        });
        expect(result?.annotation).toBe(itemMode === "1" && ["ANNOTATION", "REWORK"].includes(taskMode));
        expect(result?.review).toBe(itemMode === "1" && taskMode === "QUALITY");
      });
    }
  }
  it("缺失新参数的公共面板只读", () => {
    expect(getPanelPermissions({ params: { scenarioType: "health" }, query: { mode: "annotation" } })).toMatchObject({ annotation: false, review: false });
  });
});
