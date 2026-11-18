import { describe, expect, it } from "vitest";
import { readEnumFilterValues } from "./enum-values";

describe("服务端枚举多选值", () => {
  it("完整保留多个状态，去重且忽略勾选顺序", () => {
    expect(
      readEnumFilterValues(
        [["FAILED", "RUNNING", "FAILED", "invalid"]],
        ["RUNNING", "FAILED"],
      ),
    ).toEqual(["RUNNING", "FAILED"]);
  });
  it.each([null, undefined, [], [[]]])("清空 %j 不传筛选值", (value) => {
    expect(readEnumFilterValues(value, ["RUNNING"])).toEqual([]);
  });
  it("保留 false 字符串和旧单值", () => {
    expect(
      readEnumFilterValues([["false", "true"]], ["true", "false"]),
    ).toEqual(["true", "false"]);
    expect(readEnumFilterValues(["false"], ["true", "false"])).toEqual([
      "false",
    ]);
  });
});
