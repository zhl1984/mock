import {
  useMockFileStorage,
  failMockFileWrites,
  readTestMockRecord,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  readImageAnnotationMock,
  saveImageAnnotationMock,
} from "./image-annotation-mock";

useMockFileStorage();

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("图像标注 mock 持久化", () => {
  it("完整保存跨帧关键帧与插值，重开不只恢复当前帧", async () => {
    const snapshot = await readImageAnnotationMock("sequence-sample");
    const first = snapshot.results[0]!;
    snapshot.sequence = {
      globals: [],
      tracks: [
        {
          id: first.id,
          keyframes: { 1: first, 5: { ...first, x: 70 } },
          interpolated: { 3: { ...first, x: 46 } },
        },
      ],
    };
    await saveImageAnnotationMock("sequence-sample", snapshot);
    const reopened = await readImageAnnotationMock("sequence-sample");
    expect(reopened.sequence?.tracks[0]?.keyframes[5]?.x).toBe(70);
    expect(reopened.sequence?.tracks[0]?.interpolated[3]?.x).toBe(46);
    expect(localStorage.length).toBe(0);
  });
  it("刷新和重开后恢复结果属性、批注及提交与质检结论", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    snapshot.results[0]!.customText1 = "保存的属性";
    snapshot.results[0]!.visible = false;
    snapshot.status = "submitted";
    snapshot.review = {
      decision: "reject",
      reason: "边框有误",
      type: "must-fix",
    };
    snapshot.comments.push({
      id: "new-comment",
      order: 3,
      labelName: "车辆1",
      reason: "修正边框",
      type: "suggestion",
    });
    await saveImageAnnotationMock("sample-1", snapshot);
    sessionStorage.clear();
    vi.resetModules();
    const reopened = await import("./image-annotation-mock");
    expect(await reopened.readImageAnnotationMock("sample-1")).toEqual(
      snapshot,
    );
  });

  it("样本隔离，保存空结果不会重新生成预标注", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    snapshot.results = [];
    snapshot.comments = [];
    await saveImageAnnotationMock("sample-1", snapshot);
    expect((await readImageAnnotationMock("sample-1")).results).toEqual([]);
    expect(
      (await readImageAnnotationMock("sample-2")).results.length,
    ).toBeGreaterThan(0);
  });

  it("未保存修改不影响已存数据，写入失败保留旧快照", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    await saveImageAnnotationMock("sample-1", snapshot);
    snapshot.results = [];
    expect(
      (await readImageAnnotationMock("sample-1")).results.length,
    ).toBeGreaterThan(0);
    failMockFileWrites();
    await expect(
      saveImageAnnotationMock("sample-1", snapshot),
    ).rejects.toThrow();
    expect(
      (await readImageAnnotationMock("sample-1")).results.length,
    ).toBeGreaterThan(0);
  });

  it("损坏数据明确失败，不用种子覆盖", async () => {
    await writeTestMockRecord("image-annotation-mock:sample-1", {
      results: [null],
    });
    await expect(readImageAnnotationMock("sample-1")).rejects.toThrow();
    expect(await readTestMockRecord("image-annotation-mock:sample-1")).toEqual({
      results: [null],
    });
  });
});
