import { describe, expect, it } from "vitest";
import { filterReviewComments, groupReviewComments } from "./reviewComments";
import type { ImageAnnotationComment } from "./types";
import { createInitialImageAnnotationComments } from "./mock-data";

const review = {
  id: "first-review",
  createdAt: "2026-10-22T09:30:00+08:00",
  reviewer: "审核员甲",
};
const comments: ImageAnnotationComment[] = [
  {
    id: "c1",
    order: 1,
    labelName: "车辆1",
    reason: "调整边框",
    type: "must-fix",
    review,
  },
  {
    id: "c2",
    order: 2,
    labelName: "行人1",
    reason: "补充遮挡信息",
    type: "suggestion",
    review,
  },
  {
    id: "c3",
    order: 3,
    labelName: "车辆1",
    reason: "再次确认",
    type: "suggestion",
    review: { ...review, id: "second-review" },
  },
];

describe("按审核组织质检批注", () => {
  it("默认两张审核卡片按日期倒序，张三最新卡片包含指定的三条意见", () => {
    const cards = groupReviewComments(createInitialImageAnnotationComments());
    expect(cards.map((card) => card.reviewer)).toEqual(["张三", "李四"]);
    expect(cards[0]?.createdAtDisplay).toMatch(
      /^2026-10-22 \d{2}:\d{2}:\d{2}$/,
    );
    expect(cards[1]?.createdAtDisplay).toMatch(
      /^2026-10-21 \d{2}:\d{2}:\d{2}$/,
    );
    expect(
      cards[0]?.comments.map(({ labelName, type, reason }) => ({
        labelName,
        type,
        reason,
      })),
    ).toEqual([
      { labelName: "样本", type: "suggestion", reason: "所有标签未贴边。" },
      { labelName: "车辆1", type: "must-fix", reason: "车牌号未填写" },
      { labelName: "行人1", type: "must-fix", reason: "是否戴口罩信息有误" },
    ]);
  });

  it("卡片按审核时间排序而不是输入顺序，未记录日期的历史卡片放末尾", () => {
    const cards = groupReviewComments([
      {
        ...comments[0]!,
        review: {
          ...review,
          id: "newest",
          createdAt: "2026-10-22T10:30:00+08:00",
        },
      },
      {
        ...comments[1]!,
        review: {
          ...review,
          id: "oldest",
          createdAt: "2026-10-21T16:20:00+08:00",
        },
      },
      { ...comments[2]!, review: undefined },
    ]);
    expect(cards.map((card) => card.id)).toEqual([
      "newest",
      "oldest",
      "legacy-review",
    ]);
  });

  it("同次审核合并多个对象，同日同审核人的不同审核仍分卡", () => {
    const cards = groupReviewComments(comments);
    expect(cards.map((card) => card.id)).toEqual([
      "second-review",
      "first-review",
    ]);
    expect(cards[1]?.comments.map((comment) => comment.labelName)).toEqual([
      "车辆1",
      "行人1",
    ]);
    expect(cards[1]?.reviewer).toBe("审核员甲");
  });

  it("搜索对象或内容只显示匹配条目，搜索审核人或日期保留整卡", () => {
    const cards = groupReviewComments(comments);
    expect(filterReviewComments(cards, " 遮挡 ")[0]?.comments).toEqual([
      comments[1],
    ]);
    expect(filterReviewComments(cards, "行人1")[0]?.comments).toEqual([
      comments[1],
    ]);
    expect(filterReviewComments(cards, "审核员甲")).toEqual(cards);
    expect(filterReviewComments(cards, "2026-10-22")).toEqual(cards);
    expect(filterReviewComments(cards, "无匹配对象")).toEqual([]);
    expect(cards[1]?.comments).toHaveLength(2);
  });

  it("旧批注归入历史卡片并保留未知元数据，空批注不回填示例", () => {
    const legacy = comments.map(({ review: _review, ...comment }) => comment);
    const cards = groupReviewComments(legacy);
    expect(cards).toHaveLength(1);
    expect(cards[0]?.comments).toHaveLength(3);
    expect(cards[0]?.createdAtDisplay).toBe("");
    expect(cards[0]?.reviewer).toBe("");
    expect(groupReviewComments([])).toEqual([]);
  });
});
