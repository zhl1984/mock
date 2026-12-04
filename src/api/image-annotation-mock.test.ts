import {
  useMockFileStorage,
  failMockFileWrites,
  readTestMockRecord,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
import { beforeEach, describe, expect, it, vi } from "vitest";
let mockApi: typeof import("./image-annotation-mock");
/** 使用当前页面模块实例读取样本，重载模块模拟浏览器刷新。 */
const readImageAnnotationMock = (sampleId: string) =>
  mockApi.readImageAnnotationMock(sampleId);
/** 所有保存均经过真实业务 API，断言当前会话及文件是否发生变化。 */
const saveImageAnnotationMock: (typeof import("./image-annotation-mock"))["saveImageAnnotationMock"] =
  (sampleId, snapshot) => mockApi.saveImageAnnotationMock(sampleId, snapshot);

useMockFileStorage();

beforeEach(async () => {
  vi.resetModules();
  mockApi = await import("./image-annotation-mock");
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("图像标注 mock 会话", () => {
  it("车道线保存和重新加载保留原线及子线属性", async () => {
    const result = {
      id: "lane-1",
      label: "Lane(车道线)",
      order: 1,
      x: 10,
      y: 10,
      width: 20,
      height: 20,
      visible: true,
      isAiSuggestion: false,
      shape: "line" as const,
      points: [
        { x: 10, y: 10 },
        { x: 20, y: 15 },
        { x: 30, y: 30 },
      ],
      choiceAttributes: { category: "机动车道线" },
      subLines: [
        { endIndex: 1, choiceAttributes: { color: "白色" } },
        { endIndex: 2, choiceAttributes: { color: "黄色" } },
      ],
    };
    await mockApi.saveLaneLineAnnotationMock("sub-line-roundtrip", {
      results: [result],
      comments: [],
      status: "draft",
    });
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    const restored =
      await mockApi.readLaneLineAnnotationMock("sub-line-roundtrip");
    expect(restored.results).toEqual([result]);
  });

  it.each(["", "   ", "自定义名称"])(
    "保存和模块刷新保留全局对象名称草稿 %j",
    async (labelName) => {
      const snapshot = await readImageAnnotationMock("name-roundtrip");
      snapshot.results = snapshot.results.map((result) => ({
        ...result,
        labelName,
      }));
      snapshot.sequence = { globals: snapshot.results, tracks: [] };
      await saveImageAnnotationMock("name-roundtrip", snapshot);
      vi.resetModules();
      mockApi = await import("./image-annotation-mock");
      const restored = await readImageAnnotationMock("name-roundtrip");
      expect(restored.results.map((result) => result.labelName)).toEqual([
        labelName,
        labelName,
      ]);
      expect(
        restored.sequence?.globals.map((result) => result.labelName),
      ).toEqual([labelName, labelName]);
    },
  );

  it("两个独立矩形构成的立体框八点经保存和刷新完整恢复", async () => {
    const snapshot = await readImageAnnotationMock("cuboid-roundtrip");
    const cuboid = {
      id: "cuboid-1",
      label: "小轿车",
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
    snapshot.results.push(cuboid);
    snapshot.sequence = {
      globals: [],
      tracks: [{ id: cuboid.id, keyframes: { 1: cuboid }, interpolated: {} }],
    };
    await saveImageAnnotationMock("cuboid-roundtrip", snapshot);
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    const restored = await readImageAnnotationMock("cuboid-roundtrip");
    expect(restored.results.find((result) => result.id === cuboid.id)).toEqual(
      cuboid,
    );
    expect(restored.sequence).toEqual(snapshot.sequence);
  });
  it("骨骼点坐标、名称及连线颜色随跨帧快照保存恢复", async () => {
    const snapshot = await readImageAnnotationMock("skeleton-roundtrip");
    const skeleton = {
      id: "skeleton-1",
      label: "人体",
      order: 1,
      x: 20,
      y: 20,
      width: 30,
      height: 40,
      visible: true,
      isAiSuggestion: false,
      shape: "skeleton" as const,
      points: [
        { x: 20, y: 20 },
        { x: 50, y: 60 },
      ],
      skeleton: {
        labelId: "body",
        color: "#662af5",
        points: [
          { id: "head", name: "头", color: "#ff0000" },
          { id: "foot", name: "脚", color: "#00ff00" },
        ],
        edges: [
          { id: "edge", startId: "head", endId: "foot", color: "#ffaa00" },
        ],
      },
    };
    const states = { head: "predicted" as const, foot: "occluded" as const };
    const result = { ...skeleton, skeletonPointStates: states };
    snapshot.results.push(result);
    snapshot.sequence = {
      globals: [],
      tracks: [
        {
          id: skeleton.id,
          keyframes: {
            1: result,
            2: {
              ...skeleton,
              points: [
                { x: 30, y: 30 },
                { x: 60, y: 70 },
              ],
            },
          },
          interpolated: {},
        },
      ],
    };
    await saveImageAnnotationMock("skeleton-roundtrip", snapshot);
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    const restored = await readImageAnnotationMock("skeleton-roundtrip");
    expect(
      restored.results.find((result) => result.id === skeleton.id),
    ).toEqual(result);
    expect(restored.sequence).toEqual(snapshot.sequence);
  });
  it("Mask 像素及跨帧身份经现有保存恢复，损坏游程不能加载", async () => {
    const snapshot = await readImageAnnotationMock("mask-roundtrip");
    const mask = {
      id: "mask-1",
      label: "小轿车",
      order: 1,
      x: 10,
      y: 10,
      width: 20,
      height: 10,
      visible: true,
      isAiSuggestion: false,
      shape: "mask" as const,
      mask: { width: 10, height: 10, runs: [11, 2] },
    };
    snapshot.results.push(mask);
    snapshot.sequence = {
      globals: snapshot.results.filter((result) => result.isGlobalTag),
      tracks: [
        {
          id: mask.id,
          keyframes: {
            1: mask,
            3: { ...mask, mask: { ...mask.mask, runs: [22, 2] } },
          },
          interpolated: {},
        },
      ],
    };
    await saveImageAnnotationMock("mask-roundtrip", snapshot);
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    const restored = await readImageAnnotationMock("mask-roundtrip");
    expect(restored.sequence?.tracks[0].keyframes).toEqual(
      snapshot.sequence.tracks[0].keyframes,
    );
    expect(
      restored.results.find((result) => result.id === mask.id)?.mask,
    ).toEqual(mask.mask);
    await writeTestMockRecord("image-annotation-mock:broken-mask", {
      ...snapshot,
      results: [{ ...mask, mask: { width: 10, height: 10, runs: [99, 5] } }],
    });
    await expect(readImageAnnotationMock("broken-mask")).rejects.toThrow();
  });

  it("道路按样本保存，刷新后恢复所有字段且其他样本保持默认", async () => {
    const snapshot = await readImageAnnotationMock("road-sample");
    expect(snapshot.results[1]).toMatchObject({
      id: "global-event",
      label: "道路",
      labelName: "道路",
      roadType: "高速",
      trafficFlow: "稀疏",
      sceneComplexity: "简单",
      intersectionType: "十字",
    });
    expect(snapshot.results[1]!.laneCount).toBeUndefined();
    Object.assign(snapshot.results[1]!, {
      roadType: "城区",
      trafficFlow: "密集",
      sceneComplexity: "中等",
      intersectionType: "丁字",
      laneCount: 6,
    });
    snapshot.sequence = { globals: snapshot.results, tracks: [] };
    await saveImageAnnotationMock("road-sample", snapshot);
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    expect(await readImageAnnotationMock("road-sample")).toEqual(snapshot);
    expect(
      (await readImageAnnotationMock("other-road-sample")).results[1],
    ).toMatchObject({ roadType: "高速", trafficFlow: "稀疏" });
  });

  it("旧事件数据和对应批注迁移为道路并补默认值，保留环境和正文", async () => {
    const snapshot = await readImageAnnotationMock("legacy-road");
    const legacy = {
      ...snapshot.results[1]!,
      label: "事件",
      labelName: "事件",
    };
    delete legacy.roadType;
    delete legacy.trafficFlow;
    delete legacy.sceneComplexity;
    delete legacy.intersectionType;
    snapshot.results[1] = legacy;
    snapshot.sequence = {
      globals: [
        snapshot.results[0]!,
        { ...legacy, roadType: "桥梁", laneCount: 2 },
      ],
      tracks: [],
    };
    snapshot.comments.push({
      id: "old-event-comment",
      order: 6,
      labelName: "事件",
      reason: "道路需确认",
      type: "suggestion",
    });
    localStorage.setItem(
      "image-annotation-draft:v1:legacy-road",
      JSON.stringify(snapshot),
    );
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    const restored = await readImageAnnotationMock("legacy-road");
    expect(restored.results[1]).toMatchObject({
      label: "道路",
      roadType: "高速",
      trafficFlow: "稀疏",
      sceneComplexity: "简单",
      intersectionType: "十字",
    });
    expect(restored.sequence?.globals[1]).toMatchObject({
      labelName: "道路",
      roadType: "桥梁",
      laneCount: 2,
    });
    expect(restored.results[0]).toEqual(snapshot.results[0]);
    expect(restored.comments.at(-1)).toMatchObject({
      labelName: "道路",
      reason: "道路需确认",
    });
  });

  it.each([
    { laneCount: 0 },
    { laneCount: 1.5 },
    { laneCount: -1 },
    { roadType: "未知" },
  ])("拒绝损坏的道路属性 %j", async (patch) => {
    const snapshot = await readImageAnnotationMock("invalid-road");
    snapshot.results[1] = {
      ...snapshot.results[1]!,
      ...patch,
    } as (typeof snapshot.results)[number];
    localStorage.setItem(
      "image-annotation-draft:v1:invalid-road",
      JSON.stringify(snapshot),
    );
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    await expect(readImageAnnotationMock("invalid-road")).rejects.toThrow(
      "Invalid image annotation draft",
    );
  });

  it("环境默认首项，按样本保存全部属性并在刷新后恢复", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    expect(snapshot.results[0]).toMatchObject({
      id: "global-weather",
      label: "环境",
      labelName: "环境",
      weather: "晴天",
      timeOfDay: "白天",
      lighting: "强光",
      roadCondition: "干燥",
    });
    Object.assign(snapshot.results[0]!, {
      weather: "雾天",
      timeOfDay: "黎明",
      lighting: "弱光",
      roadCondition: "积雪",
    });
    snapshot.sequence = { globals: snapshot.results, tracks: [] };
    await saveImageAnnotationMock("sample-1", snapshot);
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    expect(await readImageAnnotationMock("sample-1")).toEqual(snapshot);
    expect(
      (await readImageAnnotationMock("sample-2")).results[0],
    ).toMatchObject({
      weather: "晴天",
      timeOfDay: "白天",
      lighting: "强光",
      roadCondition: "干燥",
    });
  });

  it("旧天气快照迁移当前结果和跨帧全局属性，保留对象与批注正文", async () => {
    const snapshot = await readImageAnnotationMock("legacy-environment");
    const legacy = {
      ...snapshot.results[0]!,
      label: "天气",
      labelName: "天气",
    };
    delete legacy.weather;
    delete legacy.timeOfDay;
    delete legacy.lighting;
    delete legacy.roadCondition;
    snapshot.results[0] = legacy;
    snapshot.sequence = {
      globals: [{ ...legacy, weather: "雨天" }, snapshot.results[1]!],
      tracks: [],
    };
    snapshot.comments.push({
      id: "environment-comment",
      order: 6,
      labelName: "天气",
      reason: "天气信息有误",
      type: "suggestion",
    });
    localStorage.setItem(
      "image-annotation-draft:v1:legacy-environment",
      JSON.stringify(snapshot),
    );
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    const restored = await readImageAnnotationMock("legacy-environment");
    expect(restored.results[0]).toMatchObject({
      id: legacy.id,
      label: "环境",
      labelName: "环境",
      weather: "晴天",
      timeOfDay: "白天",
      lighting: "强光",
      roadCondition: "干燥",
    });
    expect(restored.sequence?.globals[0]).toMatchObject({
      label: "环境",
      weather: "雨天",
    });
    expect(restored.results[1]).toEqual(snapshot.results[1]);
    expect(restored.comments.at(-1)).toMatchObject({
      labelName: "环境",
      reason: "天气信息有误",
    });
  });

  it("环境属性枚举损坏时明确报错", async () => {
    const snapshot = await readImageAnnotationMock("invalid-environment");
    localStorage.setItem(
      "image-annotation-draft:v1:invalid-environment",
      JSON.stringify({
        ...snapshot,
        results: [{ ...snapshot.results[0], roadCondition: "unknown" }],
      }),
    );
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    await expect(
      readImageAnnotationMock("invalid-environment"),
    ).rejects.toThrow("Invalid image annotation draft");
  });

  it("五个样本初始均无预置标注，手动新建对象可在当前会话保存", async () => {
    for (let sample = 1; sample <= 5; sample++) {
      const snapshot = await readImageAnnotationMock(`sample-${sample}`);
      expect(snapshot.results.filter((result) => !result.isGlobalTag)).toEqual(
        [],
      );
      expect(snapshot.sequence?.tracks ?? []).toEqual([]);
    }
    const snapshot = await readImageAnnotationMock("sample-1");
    snapshot.results.push({
      id: "manual-car",
      label: "小轿车",
      order: 1,
      x: 10,
      y: 20,
      width: 15,
      height: 10,
      visible: true,
      isAiSuggestion: false,
    });
    await saveImageAnnotationMock("sample-1", snapshot);
    expect((await readImageAnnotationMock("sample-1")).results).toEqual(
      snapshot.results,
    );
    expect(
      (await readImageAnnotationMock("sample-2")).results.every(
        (result) => result.isGlobalTag,
      ),
    ).toBe(true);
  });

  it("恢复审核批次与元数据，兼容无元数据旧批注并拒绝损坏的新元数据", async () => {
    const snapshot = await readImageAnnotationMock("review-sample");
    const review = {
      id: "review-1",
      createdAt: "2026-10-22T09:30:00+08:00",
      reviewer: "审核员",
    };
    snapshot.activeReview = review;
    snapshot.comments.push({
      id: "legacy",
      order: 3,
      labelName: "行人1",
      reason: "旧版批注",
      type: "must-fix",
    });
    snapshot.comments[0]!.review = review;
    await saveImageAnnotationMock("review-sample", snapshot);
    expect(await readImageAnnotationMock("review-sample")).toEqual(snapshot);
    localStorage.setItem(
      "image-annotation-draft:v1:review-sample",
      JSON.stringify({
        ...snapshot,
        activeReview: { ...review, createdAt: "invalid" },
      }),
    );
    vi.resetModules();
    mockApi = await import("./image-annotation-mock");
    await expect(readImageAnnotationMock("review-sample")).rejects.toThrow();
  });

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
    vi.resetModules();
    const refreshedApi = await import("./image-annotation-mock");
    const reopened =
      await refreshedApi.readImageAnnotationMock("sequence-sample");
    expect(reopened.sequence?.tracks[0]?.keyframes[5]?.x).toBe(70);
    expect(reopened.sequence?.tracks[0]?.interpolated[3]?.x).toBe(46);
    expect(localStorage.length).toBe(1);
  });
  it("刷新保留标注属性、提交和审核修改，不恢复已删除的批注", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    snapshot.results.push({
      id: "car-with-attributes",
      label: "小轿车",
      order: 1,
      x: 10,
      y: 20,
      width: 15,
      height: 10,
      visible: true,
      isAiSuggestion: false,
      occlusion: "部分遮挡",
      licensePlate: "浙A12345",
      openDoors: ["右前门", "后备箱"],
    });
    snapshot.results.push({
      id: "pedestrian-with-attributes",
      label: "行人",
      order: 1,
      x: 10,
      y: 20,
      width: 15,
      height: 10,
      visible: true,
      isAiSuggestion: false,
      occlusion: "无遮挡",
      wearsMask: "否",
    });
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
    snapshot.comments = snapshot.comments.filter(
      (comment) => comment.id !== "comment-1",
    );
    await saveImageAnnotationMock("sample-1", snapshot);
    expect(await readImageAnnotationMock("sample-1")).toEqual(snapshot);
    expect(
      await readTestMockRecord("image-annotation-mock:sample-1"),
    ).toBeUndefined();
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
    vi.resetModules();
    const refreshed = await import("./image-annotation-mock");
    expect(
      (await refreshed.readImageAnnotationMock("sample-1")).results,
    ).toEqual([]);
    expect(
      (await readImageAnnotationMock("sample-2")).results.length,
    ).toBeGreaterThan(0);
  });

  it("独立副本隔离未保存修改，保存不依赖文件写入", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    await saveImageAnnotationMock("sample-1", snapshot);
    snapshot.results = [];
    expect(
      (await readImageAnnotationMock("sample-1")).results.length,
    ).toBeGreaterThan(0);
    failMockFileWrites();
    await saveImageAnnotationMock("sample-1", snapshot);
    expect((await readImageAnnotationMock("sample-1")).results).toEqual([]);
    expect(
      await readTestMockRecord("image-annotation-mock:sample-1"),
    ).toBeUndefined();
  });

  it("旧文件已删除批注时仍恢复两张初始卡片，不改写样例文件", async () => {
    const initial = await readImageAnnotationMock("sample-1");
    const oldSnapshot = {
      ...initial,
      comments: [],
      activeReview: {
        id: "old-review",
        createdAt: "2026-10-22T10:30:00+08:00",
        reviewer: "旧审核人",
      },
    };
    await writeTestMockRecord("image-annotation-mock:sample-1", oldSnapshot);
    vi.resetModules();
    const refreshed = await import("./image-annotation-mock");
    const restored = await refreshed.readImageAnnotationMock("sample-1");
    expect(restored.comments).toEqual(initial.comments);
    expect(restored.activeReview).toBeUndefined();
    expect(await readTestMockRecord("image-annotation-mock:sample-1")).toEqual(
      oldSnapshot,
    );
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

  it("浏览器暂存失败保留原快照，明确返回失败", async () => {
    const initial = await readImageAnnotationMock("sample-1");
    const next = { ...initial, results: [], status: "saved" as const };
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    await expect(saveImageAnnotationMock("sample-1", next)).rejects.toThrow(
      "Quota exceeded",
    );
    expect(await readImageAnnotationMock("sample-1")).toEqual(initial);
  });
});
