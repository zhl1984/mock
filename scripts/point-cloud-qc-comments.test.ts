import { describe, expect, it } from "vitest";
import {
  createQcComment,
  sameQcTarget,
  upsertQcComment,
  groupQcComments,
} from "../point-cloud-designer/src/common/qcComments";
import { createQcCommentSamples } from "../point-cloud-designer/src/common/qcCommentSamples";

describe("点云审核批注", () => {
  it("同审核批次同对象更新，跨帧、跨样本和历史审核保留独立批注", () => {
    const target = {
      scope: "object" as const,
      clipId: "a",
      frameId: "f1",
      trackId: "car",
    };
    const old = createQcComment(target, "历史", { reviewId: "old" });
    const first = createQcComment(target, "首次", { reviewId: "current" });
    const other = createQcComment({ ...target, frameId: "f2" }, "另一帧", {
      reviewId: "current",
    });
    const next = createQcComment(target, "更新", {
      reviewId: "current",
      nature: "suggested",
    });
    const updated = upsertQcComment([first, other, old], next);
    expect(updated).toHaveLength(3);
    expect(updated[0]).toMatchObject({
      id: first.id,
      createdAt: first.createdAt,
      content: "更新",
      nature: "suggested",
    });
    expect(updated.slice(1)).toEqual([other, old]);
    expect(sameQcTarget(first, { ...target, clipId: "b" })).toBe(false);
    expect(sameQcTarget(first, { ...target, frameId: "f2" })).toBe(false);
  });
  it("真实帧对象生成多轮可定位种子，空标注样本不补示例", () => {
    const objects = {
      f1: [{ uuid: "o1", trackId: "car", trackName: "1", classId: "Car" }],
      f2: [{ uuid: "o2", trackId: "car", trackName: "1", classId: "Car" }],
    };
    const seed = createQcCommentSamples(
      "clip",
      [{ id: "f1" }, { id: "f2" }],
      objects,
      () => "小轿车",
    );
    expect(seed.some((item) => item.scope === "clip")).toBe(true);
    expect(
      seed.some((item) => item.frameNo === 2 && item.objectId === "o2"),
    ).toBe(true);
    expect(groupQcComments(seed)).toHaveLength(2);
    expect(
      createQcCommentSamples("empty", [{ id: "f1" }], {}, () => ""),
    ).toEqual([]);
  });
  it("批次搜索命中审核人显示整卡，命中正文只显示对应条目", () => {
    const seed = createQcCommentSamples(
      "clip",
      [{ id: "f1" }],
      { f1: [{ uuid: "o1", trackId: "car", trackName: "1", classId: "Car" }] },
      () => "小轿车",
    );
    expect(groupQcComments(seed, "张三")[0].comments).toHaveLength(2);
    expect(groupQcComments(seed, "前边缘")[0].comments).toHaveLength(1);
    expect(groupQcComments(seed, "不存在")).toEqual([]);
  });
});
