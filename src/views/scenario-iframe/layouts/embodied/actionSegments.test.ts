import { expect, it } from "vitest";
import { readSegments, updateSegment } from "./actionSegments";
import { emptyAction } from "./actionProperty";

it("全量列表保留数字身份，无 activeId 不默认激活，非法或重复身份拒绝", () => {
  const item = { id: 1, name: "定位商品", ...emptyAction() };
  expect(readSegments({ items: [item] })?.activeId).toBeNull();
  expect(readSegments({ items: [item], activeId: 2 })).toBeNull();
  expect(readSegments({ items: [item, item] })).toBeNull();
  expect(readSegments({ items: [{ ...item, start: -1 }] })).toBeNull();
});

it("只更新激活项并隔离属性，切标签清空旧名称", () => {
  const items = [1, 2].map((id) => ({ id, name: "旧标签", ...emptyAction() }));
  const next = updateSegment(items, 2, {
    ...emptyAction(),
    labelId: 7,
    values: { hand: "left" },
  });
  expect(next[0]).toEqual(items[0]);
  expect(next[1]?.values).toEqual({ hand: "left" });
  expect(next[1]?.name).toBe("");
  expect(items[1]?.values).toEqual({});
  expect(updateSegment(items, null, emptyAction())).toBe(items);
});
