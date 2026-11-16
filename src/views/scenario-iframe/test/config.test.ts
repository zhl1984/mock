import { describe, expect, it } from "vitest";
import { validatePanels, buildPanelUrl } from "./config";

// 防止配置重复身份导致实例覆盖，或专属参数把面板指向错误样本。
describe("workbench panel configuration", () => {
  const panel = {
    id: "objects",
    layoutId: "annotation-objects-panel",
    platformType: "label" as const,
    width: 320,
    createBy: "init" as const,
  };
  it("rejects duplicate ids before creating windows", () => {
    expect(() => validatePanels([panel, panel])).toThrow();
  });
  it("rejects nonpositive widths and reserved query overrides", () => {
    expect(() => validatePanels([{ ...panel, width: 0 }])).toThrow();
    expect(() =>
      validatePanels([{ ...panel, query: { itemId: "other" } }]),
    ).toThrow();
  });
  it("encodes task context without losing panel options", () => {
    const url = new URL(
      buildPanelUrl(
        "embodied",
        { taskId: "task /1", itemId: "item 2", mode: "annotation" },
        { ...panel, query: { log: "true" } },
      ),
      "http://localhost",
    );
    expect(url.pathname).toBe("/scenario-iframe/embodied/task%20%2F1/item%202");
    expect(url.searchParams.get("layoutId")).toBe(panel.layoutId);
    expect(url.searchParams.get("log")).toBe("true");
  });
});
