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

it.each([false, true])(
  "合法结束位置截断后续片段且保留属性，帧模式=%s",
  (frameMode) => {
    const data = new SegmentData();
    const video = { duration: 10, totalFrameCount: 241, avgFps: 24 };
    data.initialize({
      SEGMENT: [
        { ...original, id: 2, source: "MODEL" },
        { ...original, id: 3 },
      ],
    });
    data.state({
      segmentId: 1,
      segmentList: [
        {
          id: "earlier",
          labelId: 501,
          start: 0,
          end: 0.5,
          status: "confirmed",
        },
        { id: 1, labelId: 501, start: 1, end: 2, status: "confirmed" },
        { id: 2, labelId: 501, start: 3, end: 4, status: "confirmed" },
        { id: 3, labelId: 501, start: 5, end: 8, status: "confirmed" },
        { id: 4, labelId: 501, start: 9, end: 10, status: "confirmed" },
      ],
    });
    const form = { ...emptyAction(), labelId: 501, start: 1, end: 6 };
    data.edit(1, form, { video, frameMode });
    expect(
      data
        .items()
        .map(({ id, start, end, status }) => ({ id, start, end, status })),
    ).toEqual([
      { id: "earlier", start: 0, end: 0.5, status: "confirmed" },
      { id: 1, start: 1, end: 6, status: "pending" },
      { id: 3, start: frameMode ? 145 / 24 : 6.001, end: 8, status: "pending" },
      { id: 4, start: 9, end: 10, status: "confirmed" },
    ]);
    expect(data.items().find((item) => item.id === 3)?.values).toEqual({
      hand: "LEFT",
    });
    expect(data.collect().SEGMENT).toContainEqual(
      expect.objectContaining({ originObjectId: 2, reviewAction: "DELETE" }),
    );
    const before = data.items();
    data.edit(1, { ...form, values: { updated: true } }, { video, frameMode });
    expect(data.items().filter((item) => item.id !== 1)).toEqual(
      before.filter((item) => item.id !== 1),
    );
  },
);

it.each([false, true])("截断后无有效剩余区间就删除，帧模式=%s", (frameMode) => {
  const data = new SegmentData();
  data.initialize(null);
  data.state({
    segmentId: 1,
    segmentList: [
      { id: 1, ...emptyAction(), start: 0, end: 1 },
      { id: 2, ...emptyAction(), start: 2, end: frameMode ? 61 / 24 : 2.501 },
    ],
  });
  data.edit(
    1,
    { ...emptyAction(), start: 0, end: 2.5 },
    { frameMode, video: { duration: 10, totalFrameCount: 241, avgFps: 24 } },
  );
  expect(data.items().map((item) => item.id)).toEqual([1]);
  expect(data.activeId).toBe(1);
});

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
