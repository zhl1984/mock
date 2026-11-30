import { describe, expect, it } from "vitest";
import { matchesDmFilter } from "./dm-filter";

describe("表头枚举筛选", () => {
  it("数组字段命中任意选项，未分类只在清空筛选后出现", () => {
    const filter = { type: "enum" } as const;
    const selection = [["objectDetection", "visualQa"]];
    expect(
      matchesDmFilter(["structuredTags", "visualQa"], filter, selection),
    ).toBe(true);
    expect(matchesDmFilter(["structuredTags"], filter, selection)).toBe(false);
    expect(matchesDmFilter(undefined, filter, selection)).toBe(false);
    expect(matchesDmFilter(undefined, filter, [[]])).toBe(true);
    expect(matchesDmFilter("objectDetection", filter, selection)).toBe(true);
  });
});
