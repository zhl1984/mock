import { expect, it } from "vitest";
import {
  readSegments,
  updateSegment,
  mergeSegmentState,
} from "./actionSegments";
import { emptyAction } from "./actionProperty";

it("字符串身份保留属性，数字和字符串严格区分，空身份不复用属性", () => {
  const previous = [
    { ...emptyAction(), id: "1", name: "", values: { hand: "left" } },
  ];
  const segmentList = ["1", 1, null].map((id) => ({ ...emptyAction(), id }));
  const result = mergeSegmentState({ segmentId: "1", segmentList }, previous);
  expect(result?.activeId).toBe("1");
  expect(result?.items.map((item) => item.values)).toEqual([
    { hand: "left" },
    {},
    {},
  ]);
  expect(
    updateSegment(previous, "1", {
      ...emptyAction(),
      values: { hand: "right" },
    })[0]?.values,
  ).toEqual({ hand: "right" });
});

it("同步允许尚未分配数字身份的新建草稿", () => {
  for (const id of [undefined, null, "draft-1"]) {
    const draft = { ...emptyAction(), id, labelName: "未定义片段" };
    expect(readSegments({ items: [draft] })?.items[0]?.labelName).toBe(
      "未定义片段",
    );
  }
});

it("全量列表保留数字身份，无 activeId 不默认激活，非法或重复身份拒绝", () => {
  const item = { id: 1, name: "定位商品", ...emptyAction() };
  expect(readSegments({ items: [item] })?.activeId).toBeNull();
  expect(readSegments({ items: [item], activeId: 2 })?.activeId).toBe(2);
  expect(readSegments({ items: [item, item] })?.items).toHaveLength(2);
  expect(
    readSegments({ items: [{ ...item, start: -1 }] })?.items[0]?.start,
  ).toBe(-1);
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

it("保留未定义片段名称且无需 name", () => {
  const draft = { id: 1, ...emptyAction(), labelName: "未定义片段" };
  expect(readSegments({ items: [draft] })?.items[0]?.labelName).toBe(
    "未定义片段",
  );
});
