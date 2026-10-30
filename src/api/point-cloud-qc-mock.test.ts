import { describe, expect, it } from "vitest";
import {
  readPointCloudQcMock,
  savePointCloudQcMock,
  clearPointCloudQcMock,
  readPointCloudQcHistoryMock,
} from "./point-cloud-qc-mock";
import type { IQcComment } from "./point-cloud-qc-types";
import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";

useMockFileStorage();

/** 固定一条原始业务批注，检查真实文件存储和样本隔离。 */
function comment(clipId: string): IQcComment {
  return {
    id: `${clipId}-comment`,
    scope: "object",
    clipId,
    frameId: "f1",
    trackId: "car",
    content: "请调整框体",
    reviewerName: "张三",
    createdAt: "2026-10-29T10:00:00+08:00",
    reviewId: "r1",
  };
}

describe("点云审核批注 mock API", () => {
  it("两轮固定历史独立保存，清除当前批注不删除历史且可回滚", async () => {
    const history = {
      ...comment("a"),
      reviewId: "a-review-demo-2",
      content: "保留原历史意见",
    };
    const draft = { ...comment("a"), id: "current", reviewId: "current" };
    await savePointCloudQcMock("trial", "a", [history, draft]);
    const before = await readPointCloudQcHistoryMock("trial", "a");
    expect(new Set(before.map((item) => item.reviewId)).size).toBe(2);
    expect(
      before.every((item) => item.clipId === "a" && item.scope === "clip"),
    ).toBe(true);
    const rollback = await clearPointCloudQcMock("trial", ["a", "b"]);
    expect(await readPointCloudQcMock("trial", "a", [])).toEqual([]);
    expect(await readPointCloudQcHistoryMock("trial", "a")).toEqual(before);
    expect(
      new Set(
        (await readPointCloudQcHistoryMock("trial", "b")).map(
          (item) => item.reviewId,
        ),
      ).size,
    ).toBe(2);
    await rollback();
    expect(await readPointCloudQcMock("trial", "a", [])).toEqual([
      history,
      draft,
    ]);
    expect(await readPointCloudQcHistoryMock("trial", "a")).toEqual(before);
  });
  it("并发读改写不会覆盖其他样本，同样本已有记录不重复生成种子", async () => {
    const a = comment("a"),
      b = comment("b");
    await Promise.all([
      readPointCloudQcMock("tiny", "a", [a]),
      readPointCloudQcMock("tiny", "b", [b]),
    ]);
    expect(await readTestMockRecord("point-cloud-qc:tiny")).toEqual({
      clips: { a: [a], b: [b] },
    });
    const list = await readPointCloudQcMock("tiny", "a", []);
    list[0].content = "未保存草稿";
    expect((await readPointCloudQcMock("tiny", "a", []))[0].content).toBe(
      a.content,
    );
    expect(localStorage.length).toBe(0);
  });
  it("删除至空、清空全部及跨数据集记录互不串用，清空失败可回滚", async () => {
    const a = comment("a");
    await savePointCloudQcMock("tiny", "a", [a]);
    await savePointCloudQcMock("trial", "a", [a]);
    await savePointCloudQcMock("tiny", "b", []);
    expect(await readPointCloudQcMock("tiny", "b", [comment("b")])).toEqual([]);
    const rollback = await clearPointCloudQcMock("tiny", ["a", "b", "a__f1"]);
    expect(await readPointCloudQcMock("tiny", "a", [a])).toEqual([]);
    expect(await readPointCloudQcMock("tiny", "a__f1", [a])).toEqual([]);
    expect(await readPointCloudQcMock("trial", "a", [])).toEqual([a]);
    await rollback();
    expect(await readPointCloudQcMock("tiny", "a", [])).toEqual([a]);
  });
  it("写入失败保留旧值；损坏文件明确报错，不能以种子掩盖", async () => {
    const a = comment("a");
    await savePointCloudQcMock("tiny", "a", [a]);
    failMockFileWrites();
    await expect(savePointCloudQcMock("tiny", "a", [])).rejects.toThrow();
    expect(await readPointCloudQcMock("tiny", "a", [])).toEqual([a]);
    await writeTestMockRecord("point-cloud-qc:broken", {
      clips: { a: ["invalid"] },
    });
    await expect(readPointCloudQcMock("broken", "a", [a])).rejects.toThrow(
      "Invalid mock data",
    );
  });
});
