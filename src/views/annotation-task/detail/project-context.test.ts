import { describe, expect, it } from "vitest";
import { getTaskProjectContext } from "./project-context";

describe("项目任务详情来源", () => {
  it("仅接受与真实任务匹配且可访问的项目", () => {
    expect(
      getTaskProjectContext(
        { source: "project", projectCode: "P-1" },
        "P-1",
        true,
      ),
    ).toBe("P-1");
  });

  it("来源参数不授予项目访问权限", () => {
    expect(
      getTaskProjectContext(
        { source: "project", projectCode: "P-1" },
        "P-1",
        false,
      ),
    ).toBeUndefined();
  });

  it.each([
    {},
    { source: "project", projectCode: "P-2" },
    { source: "project", projectCode: ["P-1", "P-2"] },
    { source: ["project"], projectCode: "P-1" },
    { source: "project", projectCode: "" },
  ])("无效或不匹配来源回退原入口：%j", (query) => {
    expect(getTaskProjectContext(query, "P-1", true)).toBeUndefined();
  });

  it("详情尚未加载时不信任来源项目", () => {
    expect(
      getTaskProjectContext(
        { source: "project", projectCode: "P-1" },
        undefined,
        true,
      ),
    ).toBeUndefined();
  });
});
