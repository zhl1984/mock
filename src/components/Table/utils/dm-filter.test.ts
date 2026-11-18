import { describe, expect, it } from "vitest";
import { readEnumFilterValue } from "./dm-filter";

describe("枚举筛选值读取", () => {
  it("单选标量和单元素数组都能取出选项值", () => {
    expect(readEnumFilterValue("RUNNING")).toBe("RUNNING");
    expect(readEnumFilterValue(["RUNNING"])).toBe("RUNNING");
    expect(readEnumFilterValue([0])).toBe(0);
    expect(readEnumFilterValue([false])).toBe(false);
  });

  it("多选包装只取第一项，空选择视为未筛选", () => {
    expect(readEnumFilterValue([["RUNNING", "PENDING"]])).toBe("RUNNING");
    expect(readEnumFilterValue([])).toBeUndefined();
    expect(readEnumFilterValue([[]])).toBeUndefined();
    expect(readEnumFilterValue(undefined)).toBeUndefined();
    expect(readEnumFilterValue(null)).toBeNull();
  });
});
