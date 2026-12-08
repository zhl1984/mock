import { expect, it } from "vitest";
import { matchesDmFilter } from "./dm-filter";

it("客户端枚举筛选支持数组字段任意命中", () => {
  expect(
    matchesDmFilter(["detection", "caption"], { type: "enum" }, [["caption"]]),
  ).toBe(true);
  expect(matchesDmFilter(["detection"], { type: "enum" }, [["caption"]])).toBe(
    false,
  );
  expect(
    matchesDmFilter(["caption"], { type: "enum", multiple: false }, [
      "caption",
    ]),
  ).toBe(true);
});
it("标量字段及清空筛选保持原有行为", () => {
  expect(matchesDmFilter("caption", { type: "enum" }, [["caption"]])).toBe(
    true,
  );
  expect(matchesDmFilter("detection", { type: "enum" }, [["caption"]])).toBe(
    false,
  );
  expect(matchesDmFilter([], { type: "enum" }, [[]])).toBe(true);
});
