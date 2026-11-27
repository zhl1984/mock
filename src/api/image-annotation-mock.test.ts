import { beforeEach, describe, expect, it, vi } from "vitest";
let api: typeof import("./image-annotation-mock");
beforeEach(async () => {
  vi.resetModules();
  api = await import("./image-annotation-mock");
}, 30000);
/** 保存限定当前页面会话，刷新恢复源码样例；不使用旧浏览器草稿。 */
describe("图像标注会话", () => {
  it("完整快照在会话中保留，读取与保存均隔离外部修改", async () => {
    const initial = await api.readImageAnnotationMock("sample-1");
    const source = {
      ...initial,
      results: [],
      comments: [],
      status: "saved" as const,
    };
    await api.saveImageAnnotationMock("sample-1", source);
    source.status = "saved";
    const saved = await api.readImageAnnotationMock("sample-1");
    expect(saved.results).toEqual([]);
    expect(saved.comments).toEqual([]);
    saved.status = "submitted";
    expect((await api.readImageAnnotationMock("sample-1")).status).toBe(
      "saved",
    );
  });
  it("刷新恢复初始样例，保存的空集合不会污染其他样本", async () => {
    const initial = await api.readImageAnnotationMock("sample-1");
    await api.saveImageAnnotationMock("sample-1", {
      ...initial,
      results: [],
      status: "submitted",
    });
    expect((await api.readImageAnnotationMock("sample-2")).status).toBe(
      "draft",
    );
    vi.resetModules();
    const reopened = await import("./image-annotation-mock");
    expect((await reopened.readImageAnnotationMock("sample-1")).status).toBe(
      initial.status,
    );
  });
  it("保存立体框的八个控制点及跨帧结构", async () => {
    const initial = await api.readImageAnnotationMock("cuboid-roundtrip");
    const cuboid = {
      id: "cuboid-1",
      label: "车辆",
      order: 1,
      x: 10,
      y: 10,
      width: 70,
      height: 70,
      visible: true,
      isAiSuggestion: false,
      shape: "cuboid" as const,
      points: [
        { x: 10, y: 10 },
        { x: 30, y: 10 },
        { x: 30, y: 40 },
        { x: 10, y: 40 },
        { x: 50, y: 20 },
        { x: 80, y: 20 },
        { x: 80, y: 80 },
        { x: 50, y: 80 },
      ],
    };
    const snapshot = {
      ...initial,
      results: [cuboid],
      sequence: {
        globals: [],
        tracks: [{ id: cuboid.id, keyframes: { 1: cuboid }, interpolated: {} }],
      },
    };
    await api.saveImageAnnotationMock("cuboid-roundtrip", snapshot);
    expect(
      (await api.readImageAnnotationMock("cuboid-roundtrip")).sequence,
    ).toEqual(snapshot.sequence);
  });
  it("禁止浏览器业务持久化和网络时仍可保存", async () => {
    const network = vi.fn(() => {
      throw new Error("Network forbidden");
    });
    vi.stubGlobal("fetch", network);
    const storage = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("Persistence forbidden");
      });
    try {
      const initial = await api.readImageAnnotationMock("sample-1");
      await api.saveImageAnnotationMock("sample-1", {
        ...initial,
        status: "saved",
      });
      expect((await api.readImageAnnotationMock("sample-1")).status).toBe(
        "saved",
      );
      expect(storage).not.toHaveBeenCalled();
      expect(network).not.toHaveBeenCalled();
    } finally {
      storage.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
