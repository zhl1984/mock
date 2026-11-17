import { effectScope, ref } from "vue";
import { describe, expect, it } from "vitest";
import {
  synchronizeTrackAttributes,
  selectedAttributePatch,
  syncResultSize,
  type AttributeSyncField,
  type AttributeSyncOptions,
} from "./attributeSync";
import { useAnnotationSequence } from "./useAnnotationSequence";
import { decodeMask, encodeMask, maskBounds } from "./mask";
import type { AnnotationSequence, ImageAnnotationResult } from "./types";

/** 不同帧保留明显不同的位置、尺寸和属性，用于检查字段隔离。 */
function rectangle(
  patch: Partial<ImageAnnotationResult> = {},
): ImageAnnotationResult {
  return {
    id: "track-a",
    label: "小轿车",
    order: 1,
    x: 10,
    y: 20,
    width: 20,
    height: 10,
    visible: true,
    isAiSuggestion: false,
    labelName: "小轿车1",
    licensePlate: "京A12345",
    openDoors: ["右前门"],
    occlusion: "无遮挡",
    ...patch,
  };
}
const options: AttributeSyncOptions = {
  startFrame: 1,
  endFrame: 9,
  size: true,
  attributes: ["licensePlate", "openDoors"],
};
/** 包含缺失帧、插帧、不同trackID及全局数据。 */
function fixture(): AnnotationSequence {
  return {
    globals: [rectangle({ id: "global", isGlobalTag: true })],
    tracks: [
      {
        id: "track-a",
        keyframes: {
          1: rectangle(),
          5: rectangle({
            x: 50,
            y: 50,
            width: 10,
            height: 20,
            labelName: "帧5",
            licensePlate: "旧值",
            openDoors: [],
            visible: false,
            isAiSuggestion: true,
          }),
        },
        interpolated: { 3: rectangle({ x: 40, licensePlate: "插帧旧值" }) },
      },
      {
        id: "track-b",
        keyframes: {
          5: rectangle({ id: "track-b", licensePlate: "其他对象" }),
        },
        interpolated: {},
      },
    ],
  };
}

describe("同trackID属性同步", () => {
  it("同步配置不能覆盖轨迹共享的标签类型和名称", () => {
    expect(
      selectedAttributePatch(rectangle(), [
        "label",
        "labelName",
        "occlusion",
      ] as AttributeSyncField[]),
    ).toEqual({ occlusion: "无遮挡" });
  });

  it("名称和类型跨关键帧与插帧保持一致，普通属性和其他轨迹隔离", () => {
    const scope = effectScope();
    scope.run(() => {
      const frame = ref(3);
      const state = useAnnotationSequence(ref("sample"), frame);
      const original = fixture();
      state.restore(original);
      const historyCount = state.history.value.length;
      state.updateFrameAttributes("track-a", { labelName: "共享名称" });
      const renamed = state.sequence.value.tracks[0];
      for (const result of [
        ...Object.values(renamed.keyframes),
        ...Object.values(renamed.interpolated),
      ])
        expect(result.labelName).toBe("共享名称");
      expect(state.history.value).toHaveLength(historyCount + 1);
      expect(renamed.keyframes[5].licensePlate).toBe("旧值");
      state.undo();
      expect(state.sequence.value.tracks[0]).toEqual(original.tracks[0]);
      state.redo();
      state.updateFrameAttributes("track-a", {
        label: "行人",
        wearsMask: "是",
      });
      const changed = state.sequence.value.tracks[0];
      for (const result of [
        ...Object.values(changed.keyframes),
        ...Object.values(changed.interpolated),
      ]) {
        expect(result.label).toBe("行人");
        expect(result.labelName).toBe("共享名称");
        expect(result.licensePlate).toBeUndefined();
        expect(result.openDoors).toBeUndefined();
      }
      expect(changed.interpolated[3].wearsMask).toBe("是");
      expect(changed.keyframes[1].wearsMask).toBe("否");
      expect(changed.keyframes[5]).toMatchObject({
        x: 50,
        y: 50,
        width: 10,
        height: 20,
      });
      expect(state.sequence.value.tracks[1]).toEqual(original.tracks[1]);
      expect(state.sequence.value.globals).toEqual(original.globals);
    });
    scope.stop();
  });

  it("保留中心和未选字段，仅同步范围内已存在帧，其他轨迹和源快照不变", () => {
    const before = fixture();
    const snapshot = structuredClone(before);
    const synced = synchronizeTrackAttributes(before, "track-a", 1, 10, {
      ...options,
      startFrame: 4,
      endFrame: 6,
    });
    expect(synced.updatedFrames).toBe(1);
    expect(synced.skippedSizes).toBe(0);
    const track = synced.sequence.tracks[0];
    expect(Object.keys(track.keyframes)).toEqual(["1", "5"]);
    expect(track.keyframes[5]).toMatchObject({
      x: 45,
      y: 55,
      width: 20,
      height: 10,
      licensePlate: "京A12345",
      openDoors: ["右前门"],
      labelName: "帧5",
      visible: false,
      isAiSuggestion: true,
    });
    expect(track.interpolated).toEqual(before.tracks[0].interpolated);
    expect(synced.sequence.tracks[1]).toBe(before.tracks[1]);
    expect(synced.sequence.globals).toBe(before.globals);
    expect(before).toEqual(snapshot);
    expect(track.keyframes[5].openDoors).not.toBe(track.keyframes[1].openDoors);
  });

  it("属性单独勾选、清空和插帧身份保持，尺寸不勾选时几何不变", () => {
    const before = fixture();
    before.tracks[0].keyframes[1].licensePlate = "";
    const synced = synchronizeTrackAttributes(before, "track-a", 1, 10, {
      ...options,
      size: false,
      attributes: ["licensePlate"],
    });
    expect(synced.updatedFrames).toBe(2);
    expect(synced.sequence.tracks[0].interpolated[3]).toEqual({
      ...before.tracks[0].interpolated[3],
      licensePlate: "",
    });
    expect(synced.sequence.tracks[0].keyframes[5]).toEqual({
      ...before.tracks[0].keyframes[5],
      licensePlate: "",
    });
  });

  it("非法范围、空选项、缺失源帧和未知trackID均不写入", () => {
    const before = fixture();
    for (const config of [
      { ...options, startFrame: 0 },
      { ...options, endFrame: 11 },
      { ...options, startFrame: 6, endFrame: 5 },
      { ...options, startFrame: 1.5 },
      { ...options, size: false, attributes: [] },
    ])
      expect(
        synchronizeTrackAttributes(before, "track-a", 1, 10, config).sequence,
      ).toBe(before);
    expect(
      synchronizeTrackAttributes(before, "track-a", 2, 10, options).sequence,
    ).toBe(before);
    expect(
      synchronizeTrackAttributes(before, "missing", 1, 10, options).sequence,
    ).toBe(before);
  });

  it("普通编辑只改当前帧，批量同步支持一次撤销/重做及保存快照恢复", () => {
    const scope = effectScope();
    scope.run(() => {
      const frame = ref(1);
      const state = useAnnotationSequence(ref("sample"), frame);
      state.restore(fixture());
      state.selectedResultId.value = "track-a";
      expect(
        state.updateFrameAttributes("track-a", { licensePlate: "新值" }),
      ).toBe(true);
      expect(state.sequence.value.tracks[0].keyframes[5].licensePlate).toBe(
        "旧值",
      );
      const before = structuredClone(
        JSON.parse(JSON.stringify(state.sequence.value)),
      );
      const historyCount = state.history.value.length;
      state.syncAttributes("track-a", options, 10);
      expect(state.history.value).toHaveLength(historyCount + 1);
      const saved = JSON.parse(JSON.stringify(state.sequence.value));
      state.undo();
      expect(state.sequence.value).toEqual(before);
      state.redo();
      expect(state.sequence.value.tracks[0].keyframes[5].licensePlate).toBe(
        "新值",
      );
      state.restore(saved);
      expect(state.sequence.value.tracks[0].interpolated[3].licensePlate).toBe(
        "新值",
      );
      frame.value = 3;
      state.updateFrameAttributes("track-a", { licensePlate: "只改插帧" });
      expect(state.sequence.value.tracks[0].interpolated[3].licensePlate).toBe(
        "只改插帧",
      );
      expect(state.sequence.value.tracks[0].keyframes[1].licensePlate).toBe(
        "新值",
      );
      frame.value = 2;
      expect(
        state.updateFrameAttributes("track-a", { licensePlate: "缺失帧" }),
      ).toBe(false);
    });
    scope.stop();
  });

  it.each(["polygon", "line", "skeleton", "cuboid"] as const)(
    "%s尺寸仅缩放目标自身顶点，不复制源位置或轮廓",
    (shape) => {
      const source = rectangle({
        shape,
        width: 20,
        height: 10,
        points: [
          { x: 10, y: 20 },
          { x: 30, y: 30 },
        ],
      });
      const target = rectangle({
        shape,
        x: 50,
        y: 50,
        width: 10,
        height: 20,
        points: [
          { x: 50, y: 50 },
          { x: 60, y: 70 },
          { x: 55, y: 55 },
        ],
      });
      expect(syncResultSize(source, target)).toMatchObject({
        x: 45,
        y: 55,
        width: 20,
        height: 10,
        points: [
          { x: 45, y: 55 },
          { x: 65, y: 65 },
          { x: 55, y: 57.5 },
        ],
      });
    },
  );

  it.each(["x", "y"] as const)(
    "%s轴贴边的小数尺寸不会因浮点误差被跳过",
    (axis) => {
      const source = rectangle({ width: 3.7, height: 3.7 });
      const target = rectangle({
        x: 50,
        y: 50,
        width: 0.1,
        height: 0.1,
        [axis]: 98.10000000000001,
      });
      const before = fixture();
      before.tracks[0].keyframes = { 1: source, 5: target };
      before.tracks[0].interpolated = {};
      const result = synchronizeTrackAttributes(before, "track-a", 1, 10, {
        ...options,
        attributes: [],
      });
      expect(result.skippedSizes).toBe(0);
      expect(result.updatedFrames).toBe(1);
      const synced = result.sequence.tracks[0].keyframes[5];
      expect(synced.width).toBe(3.7);
      expect(synced.height).toBe(3.7);
      const dimension = axis === "x" ? "width" : "height";
      expect(synced[axis] + synced[dimension]).toBeCloseTo(100, 12);
      expect(synced[axis] + synced[dimension] / 2).toBeCloseTo(
        target[axis] + target[dimension] / 2,
        12,
      );
    },
  );

  it("越界时整帧保持原值，继续同步有效帧；固定点尺寸不受影响", () => {
    const before = fixture();
    before.tracks[0].keyframes[5].x = 0;
    const result = synchronizeTrackAttributes(
      before,
      "track-a",
      1,
      10,
      options,
    );
    expect(result.skippedSizes).toBe(1);
    expect(result.updatedFrames).toBe(1);
    expect(result.sequence.tracks[0].keyframes[5]).toBe(
      before.tracks[0].keyframes[5],
    );
    expect(result.sequence.tracks[0].interpolated[3].licensePlate).toBe(
      "京A12345",
    );
    const attributesOnly = synchronizeTrackAttributes(
      before,
      "track-a",
      1,
      10,
      { ...options, size: false },
    );
    expect(attributesOnly.skippedSizes).toBe(0);
    expect(attributesOnly.sequence.tracks[0].keyframes[5].licensePlate).toBe(
      "京A12345",
    );
    expect(
      syncResultSize(
        rectangle({ shape: "point" }),
        rectangle({ shape: "point" }),
      ),
    ).toBeUndefined();
  });

  it("实际顶点或立体框背面越界、无效顶点时不写入该帧属性", () => {
    for (const patch of [
      {
        shape: "polygon" as const,
        points: [
          { x: 50, y: 50 },
          { x: 80, y: 70 },
        ],
      },
      { shape: "line" as const, points: [{ x: Number.NaN, y: 50 }] },
      {
        shape: "cuboid" as const,
        points: [{ x: 50, y: 50 }],
        depthOffset: { x: 40, y: 0 },
      },
    ]) {
      const before = fixture();
      before.tracks[0].keyframes[1].shape = patch.shape;
      before.tracks[0].keyframes[5] = rectangle({
        x: 50,
        y: 50,
        width: 10,
        height: 20,
        licensePlate: "保留",
        ...patch,
      });
      before.tracks[0].interpolated = {};
      const result = synchronizeTrackAttributes(
        before,
        "track-a",
        1,
        10,
        options,
      );
      expect(result.skippedSizes).toBe(1);
      expect(result.updatedFrames).toBe(0);
      expect(result.sequence).toBe(before);
    }
  });

  it("Mask尺寸同步缩放目标自身像素；如占用其他轨迹则跳过且不修改其他对象", () => {
    const pixels = new Uint8Array(10000);
    for (let y = 40; y < 50; y++)
      for (let x = 40; x < 50; x++) pixels[y * 100 + x] = 1;
    const mask = encodeMask(pixels, 100, 100);
    const target = rectangle({ ...maskBounds(mask)!, mask, shape: "mask" });
    const source = rectangle({ shape: "mask", width: 20, height: 20 });
    const resized = syncResultSize(source, target)!;
    expect(resized).toMatchObject({ x: 35, y: 35, width: 20, height: 20 });
    expect(
      decodeMask(resized.mask!).reduce((sum, value) => sum + value, 0),
    ).toBe(400);
    const otherPixels = new Uint8Array(10000);
    otherPixels[35 * 100 + 35] = 1;
    const other = rectangle({
      id: "track-b",
      shape: "mask",
      mask: encodeMask(otherPixels, 100, 100),
    });
    const sequence: AnnotationSequence = {
      globals: [],
      tracks: [
        {
          id: target.id,
          keyframes: { 1: source, 2: target },
          interpolated: {},
        },
        { id: other.id, keyframes: { 2: other }, interpolated: {} },
      ],
    };
    const result = synchronizeTrackAttributes(sequence, target.id, 1, 2, {
      startFrame: 2,
      endFrame: 2,
      size: true,
      attributes: ["licensePlate"],
    });
    expect(result.skippedSizes).toBe(1);
    expect(result.sequence).toBe(sequence);
  });
});
