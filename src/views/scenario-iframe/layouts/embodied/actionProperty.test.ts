import { expect, it } from "vitest";
import {
  emptyAction,
  validRange,
  validTime,
  readAction,
} from "./actionProperty";

it("时间不能被取整或接受超过毫秒精度的值", () => {
  expect(validTime(1.123)).toBe(true);
  for (const value of [1.1234, -1, Infinity, "1", NaN])
    expect(validTime(value)).toBe(false);
  expect(validRange(0, 0)).toBe(false);
  expect(validRange(2, 1)).toBe(false);
  expect(validRange(null, 1)).toBe(true);
  expect(validRange(null, 1, true)).toBe(false);
  expect(validRange(0, 0.1, true)).toBe(true);
});

it("完整属性独立回显，损坏同步不得覆盖当前片段", () => {
  const input = {
    ...emptyAction(),
    labelId: 1,
    values: { hand: "both" },
  };
  expect(readAction(input)).toEqual(input);
  expect(readAction(input)?.values).not.toBe(input.values);
  expect(readAction({ ...input, start: 0.1234 })?.start).toBe(0.1234);
  expect(readAction({ start: 1 })).toBeNull();
});
