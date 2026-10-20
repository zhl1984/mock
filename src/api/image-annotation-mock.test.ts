import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  readImageAnnotationMock,
  saveImageAnnotationMock,
} from "./image-annotation-mock";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("图像标注 mock 持久化", () => {
  it("刷新和重开后恢复结果属性、批注及提交与质检结论", async () => {
    const snapshot = readImageAnnotationMock("sample-1");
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
    saveImageAnnotationMock("sample-1", snapshot);
    sessionStorage.clear();
    vi.resetModules();
    const reopened = await import("./image-annotation-mock");
    expect(reopened.readImageAnnotationMock("sample-1")).toEqual(snapshot);
  });

  it("样本隔离，保存空结果不会重新生成预标注", () => {
    const snapshot = readImageAnnotationMock("sample-1");
    snapshot.results = [];
    snapshot.comments = [];
    saveImageAnnotationMock("sample-1", snapshot);
    expect(readImageAnnotationMock("sample-1").results).toEqual([]);
    expect(readImageAnnotationMock("sample-2").results.length).toBeGreaterThan(
      0,
    );
  });

  it("未保存修改不影响已存数据，写入失败保留旧快照", () => {
    const snapshot = readImageAnnotationMock("sample-1");
    saveImageAnnotationMock("sample-1", snapshot);
    snapshot.results = [];
    expect(readImageAnnotationMock("sample-1").results.length).toBeGreaterThan(
      0,
    );
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    expect(() => saveImageAnnotationMock("sample-1", snapshot)).toThrow();
    expect(readImageAnnotationMock("sample-1").results.length).toBeGreaterThan(
      0,
    );
  });

  it("损坏数据明确失败，不用种子覆盖", () => {
    localStorage.setItem(
      "image-annotation-mock:sample-1",
      '{"results":[null]}',
    );
    expect(() => readImageAnnotationMock("sample-1")).toThrow();
    expect(localStorage.getItem("image-annotation-mock:sample-1")).toBe(
      '{"results":[null]}',
    );
  });
});
