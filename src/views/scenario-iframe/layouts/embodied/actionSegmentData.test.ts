import { expect, it, vi } from "vitest";
import { SegmentData } from "./actionSegmentData";
import { emptyAction } from "./actionProperty";
vi.mock("@/utils", async () => ({
  default: (await import("@/utils/lodash")).lodashUtils,
}));

const original = {
  id: 1,
  name: "拿水杯",
  labelId: 501,
  source: "HUMAN",
  reviewAction: "ADD",
  labelAttributes: { hand: "LEFT" },
  classAttributes: {
    modelObject: null,
    frontObject: {
      type: "TIME_INTERVAL",
      startSeconds: 0,
      endSeconds: 2,
      confirmationStatus: "CONFIRMED",
    },
  },
};

it("历史属性跨切换和 state 回传保留，收集独立快照且不误判修改", () => {
  const data = new SegmentData();
  data.initialize({ SEGMENT: [original] });
  data.state({
    segmentId: 1,
    segmentList: [
      { id: 1, labelId: 501, start: 0, end: 2, status: "confirmed" },
    ],
  });
  expect(data.items()[0]?.values).toEqual({ hand: "LEFT" });
  expect(data.collect().SEGMENT).toEqual([original]);
  data.edit(1, {
    ...emptyAction(),
    labelId: 501,
    labelName: "拿水杯",
    start: 0,
    end: 3,
    values: { hand: "RIGHT" },
  });
  data.state({
    segmentId: null,
    segmentList: [{ id: 1, labelId: 501, start: 0, end: 3, status: "pending" }],
  });
  expect(data.items()[0]?.values).toEqual({ hand: "RIGHT" });
  expect(data.collect().SEGMENT[0]).toMatchObject({
    id: 1,
    reviewAction: "ADD",
    labelAttributes: { hand: "RIGHT" },
    source: "HUMAN",
  });
  expect(original.labelAttributes.hand).toBe("LEFT");
});

it("人工历史删除从快照省略，新建后删除也不提交", () => {
  const data = new SegmentData();
  data.initialize({ SEGMENT: [original] });
  data.state({ segmentId: 2, segmentList: [{ id: 2, ...emptyAction() }] });
  expect(data.collect().SEGMENT).toEqual([
    expect.objectContaining({ reviewAction: "ADD", source: "HUMAN" }),
  ]);
  expect(data.collect().SEGMENT[0]).not.toHaveProperty("id");
  data.remove(2);
  expect(data.collect().SEGMENT).toEqual([]);
});

it("模型删除输出人工删除记录并关联原模型，不提交模型自身 ID", () => {
  const data = new SegmentData();
  data.initialize({
    SEGMENT: [{ ...original, source: "MODEL", reviewAction: null }],
  });
  data.state({ segmentId: null, segmentList: [] });
  const result = data.collect().SEGMENT;
  expect(result).toEqual([
    expect.objectContaining({
      source: "HUMAN",
      originObjectId: 1,
      reviewAction: "DELETE",
      classAttributes: null,
    }),
  ]);
  expect(result[0]).not.toHaveProperty("id");
});

it("模型未改时不写人工快照，编辑模型生成无模型主键的人工 MODIFY", () => {
  const data = new SegmentData();
  data.initialize({
    SEGMENT: [{ ...original, source: "MODEL", reviewAction: null }],
  });
  data.state({
    segmentId: 1,
    segmentList: [
      { id: 1, labelId: 501, start: 0, end: 2, status: "confirmed" },
    ],
  });
  expect(data.collect().SEGMENT).toEqual([]);
  data.edit(1, {
    ...emptyAction(),
    labelId: 501,
    labelName: original.name,
    start: 0,
    end: 3,
  });
  const [object] = data.collect().SEGMENT;
  expect(object).toMatchObject({
    source: "HUMAN",
    reviewAction: "MODIFY",
    originObjectId: 1,
  });
  expect(object).not.toHaveProperty("id");
  expect(object?.frontId).toEqual(expect.any(String));
});

it("state 先到时初始化补齐属性但不覆盖概要；标签改变清空属性", () => {
  const data = new SegmentData();
  data.state({
    segmentId: 1,
    segmentList: [{ id: 1, labelId: 501, start: 0, end: 4, status: "pending" }],
  });
  data.initialize({ SEGMENT: [original] });
  expect(data.items()[0]).toMatchObject({ end: 4, values: { hand: "LEFT" } });
  data.state({
    segmentId: 1,
    segmentList: [
      { id: 1, labelId: 502, start: null, end: null, status: null },
    ],
  });
  expect(data.items()[0]?.values).toEqual({});
});

it("首次 state 更换历史标签不能继承旧属性，空值不误判修改", () => {
  const data = new SegmentData();
  data.initialize({ SEGMENT: [original] });
  data.state({
    segmentId: 1,
    segmentList: [
      { id: 1, labelId: 502, start: 0, end: 2, status: "confirmed" },
    ],
  });
  expect(data.items()[0]?.values).toEqual({});
  const nullable = { ...original, name: null, labelAttributes: null };
  const other = new SegmentData();
  other.initialize({ SEGMENT: [nullable] });
  other.state({
    segmentId: 1,
    segmentList: [
      { id: 1, labelId: 501, start: 0, end: 2, status: "confirmed" },
    ],
  });
  expect(other.collect().SEGMENT).toEqual([nullable]);
});
