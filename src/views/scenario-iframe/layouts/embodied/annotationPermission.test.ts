import { describe, expect, it } from "vitest";
import { isAnnotationPanelReadonly } from "./annotationPermission";

describe("标注面板权限", () => {
  it.each([
    ["ANNOTATION", "1", false],
    ["REWORK", "1", false],
    ["READONLY", "1", false],
    ["QUALITY", "1", true],
    ["ANNOTATION", "0", true],
    ["REWORK", "0", true],
    ["QUALITY", "0", true],
    ["UNKNOWN", "1", true],
    ["ANNOTATION", undefined, true],
    [undefined, "1", true],
  ])("taskMode=%s itemMode=%s", (taskMode, itemMode, readonly) => {
    expect(isAnnotationPanelReadonly({ taskMode, itemMode })).toBe(readonly);
  });

  it("新参数优先于旧参数，旧接入方继续沿用原规则", () => {
    expect(
      isAnnotationPanelReadonly({
        taskMode: "QUALITY",
        itemMode: "1",
        mode: "annotation",
      }),
    ).toBe(true);
    expect(isAnnotationPanelReadonly({})).toBe(false);
    expect(isAnnotationPanelReadonly({ mode: "re" })).toBe(false);
    expect(isAnnotationPanelReadonly({ mode: "qc" })).toBe(true);
    expect(isAnnotationPanelReadonly({ mode: "readonly" })).toBe(true);
  });
});
