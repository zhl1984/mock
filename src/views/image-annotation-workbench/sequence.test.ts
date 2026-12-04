import { effectScope, ref } from "vue";
import { describe, expect, it } from "vitest";
import {
  canInterpolateTrack,
  interpolateTrack,
  projectSequence,
  projectMotionPaths,
  annotationCenter,
  createSequence,
} from "./sequence";
import { useAnnotationSequence } from "./useAnnotationSequence";
import {
  removeSubLineVertex,
  reverseSubLines,
  toggleSubLineSplit,
} from "./annotationSubLines";
import { applyChoiceAttributes } from "./choiceAttributes";
import { LANE_LINE_CHOICE_FIELDS } from "@/views/lane-line-designer/labels";
import { encodeMask } from "./mask";
import { createImageAnnotationTestResults } from "@/test/image-annotation-fixtures";
import { createInitialImageAnnotationResults } from "./mock-data";
import type {
  AnnotationSequence,
  AnnotationTrack,
  ImageAnnotationResult,
} from "./types";

/** 轨迹交互使用显式测试对象，新样本仍沿用工作台的空标注初始状态。 */
function useSeededAnnotationSequence(
  ...args: Parameters<typeof useAnnotationSequence>
) {
  const state = useAnnotationSequence(...args);
  state.restore(createSequence(createImageAnnotationTestResults()));
  return state;
}

/** 使用简单矩形端点便于验证插值是否按帧号比例计算。 */
function rectangle(x = 10): ImageAnnotationResult {
  return {
    id: "track-1",
    label: "车辆",
    order: 1,
    x,
    y: 20,
    width: 10,
    height: 20,
    visible: true,
    isAiSuggestion: false,
  };
}

describe("annotation overlay motion paths", () => {
  it.each([
    ["left", "deleteResult"],
    ["right", "deleteTrack"],
  ] as const)("删除基线 %s（%s）时一并删除所有相关派生线", (id, method) => {
    const scope = effectScope();
    try {
      scope.run(() => {
        const model = useAnnotationSequence(ref("lane"), ref(1));
        const line = (id: string): ImageAnnotationResult => ({
          ...rectangle(),
          id,
          shape: "line",
        });
        const derived = (
          id: string,
          boundaryIds: [string, string],
        ): ImageAnnotationResult => ({
          ...line(id),
          label: "中心线",
          centerLineSource: { boundaryIds, imageAspectRatio: 1 },
          visible: id !== "center-2",
        });
        const original = [
          line("left"),
          line("right"),
          line("other"),
          derived("center-1", ["left", "right"]),
          derived("center-2", ["right", "left"]),
          derived("independent", [id === "left" ? "right" : "left", "other"]),
        ];
        const remainingIds = [
          id === "left" ? "right" : "left",
          "other",
          "independent",
        ];
        const ids = () => model.results.value.map((result) => result.id);
        model.restore(createSequence(original));
        model.selectedResultId.value = "center-1";
        expect(model[method](id)).toBe(true);
        expect(ids()).toEqual(remainingIds);
        expect(model.selectedResultId.value).toBeUndefined();
        expect(model.history.value).toHaveLength(1);
        model.undo();
        expect(ids()).toEqual(original.map((result) => result.id));
        model.redo();
        expect(ids()).toEqual(remainingIds);
      });
    } finally {
      scope.stop();
    }
  });

  it("中心线锁定几何，修改基线后重算并共用撤销记录", () => {
    const scope = effectScope();
    try {
      scope.run(() => {
        const model = useAnnotationSequence(ref("lane"), ref(1));
        const geometry = (y: number) => ({
          x: 10,
          y,
          width: 10,
          height: 3,
          points: [
            { x: 10, y },
            { x: 20, y },
          ],
        });
        const left: ImageAnnotationResult = {
          ...rectangle(),
          ...geometry(20),
          id: "left",
          shape: "line",
        };
        const right = { ...left, ...geometry(40), id: "right", order: 2 };
        const center: ImageAnnotationResult = {
          ...left,
          ...geometry(30),
          id: "center",
          label: "中心线",
          centerLineSource: {
            boundaryIds: ["left", "right"],
            imageAspectRatio: 1,
          },
        };
        const target: ImageAnnotationResult = {
          ...center,
          id: "target",
          points: [
            { x: 40, y: 50 },
            { x: 40, y: 60 },
          ],
          centerLineSource: undefined,
        };
        const guide: ImageAnnotationResult = {
          ...center,
          id: "guide",
          label: "引导线",
          centerLineSource: undefined,
          guideLineSource: {
            boundaryIds: ["center", "target"],
            imageAspectRatio: 1,
          },
        };
        model.restore(createSequence([left, right, center, target, guide]));
        const centerPoints = () =>
          model.results.value.find(({ id }) => id === center.id)?.points;
        expect(model.updateGeometry(center.id, geometry(50))).toBe(false);
        expect(model.updateGeometry(left.id, geometry(30))).toBe(true);
        expect(centerPoints()).toEqual(geometry(35).points);
        const guidePoints = model.results.value.find(
          ({ id }) => id === guide.id,
        )?.points;
        expect(guidePoints).toHaveLength(4);
        expect(guidePoints?.[0]).toEqual({ x: 20, y: 35 });
        expect(guidePoints?.[1]?.y).toBe(35);
        expect(guidePoints?.[1]?.x).toBeGreaterThan(20);
        expect(guidePoints?.[2]?.x).toBe(40);
        expect(guidePoints?.[2]?.y).toBeLessThan(50);
        expect(guidePoints?.[3]).toEqual({ x: 40, y: 50 });
        model.undo();
        expect(centerPoints()).toEqual(geometry(30).points);
        model.redo();
        expect(centerPoints()).toEqual(geometry(35).points);
        const getGuide = () =>
          model.results.value.find(({ id }) => id === guide.id)!;
        expect(model.updateGeometry(guide.id, geometry(50))).toBe(false);
        expect(getGuide().points).toEqual(guidePoints);
        expect(
          model.updateGeometry(guide.id, {
            ...geometry(50),
            guideLineSource: {
              ...guide.guideLineSource!,
              handleScales: [1.5, 0.5],
            },
          }),
        ).toBe(true);
        const adjusted = getGuide().points!;
        expect(adjusted[0]).toEqual(guidePoints![0]);
        expect(adjusted[3]).toEqual(guidePoints![3]);
        expect(adjusted[1]!.x - 20).toBeCloseTo(
          1.5 * (guidePoints![1]!.x - 20),
        );
        expect(50 - adjusted[2]!.y).toBeCloseTo(
          0.5 * (50 - guidePoints![2]!.y),
        );
        model.undo();
        expect(getGuide().points).toEqual(guidePoints);
        model.redo();
        expect(
          model.updateCenterLineRanges(center.id, [
            [0, 0.5],
            [0, 0.5],
          ]),
        ).toBe(true);
        expect(centerPoints()).toEqual([
          { x: 10, y: 35 },
          { x: 15, y: 35 },
        ]);
        expect(
          model.results.value.find(({ id }) => id === guide.id)?.points?.[0],
        ).toEqual({ x: 15, y: 35 });
        expect(getGuide().guideLineSource?.handleScales).toEqual([1.5, 0.5]);
        expect(getGuide().points?.[1]?.y).toBe(35);
        expect(getGuide().points?.[2]?.x).toBe(40);
        model.undo();
        expect(centerPoints()).toEqual(geometry(35).points);
        expect(model.deleteResult(left.id)).toBe(true);
        expect(model.results.value.map(({ id }) => id)).toEqual([
          "right",
          "target",
        ]);
        model.undo();
        expect(
          model.results.value.find(({ id }) => id === guide.id)?.points,
        ).toEqual(adjusted);
      });
    } finally {
      scope.stop();
    }
  });

  it("拆分和反转子线保持单一对象，撤销恢复每段属性", () => {
    const scope = effectScope();
    try {
      scope.run(() => {
        const model = useAnnotationSequence(ref("lane"), ref(1));
        const result: ImageAnnotationResult = {
          ...rectangle(),
          shape: "line",
          label: "Lane(车道线)",
          points: [
            { x: 10, y: 20 },
            { x: 15, y: 35 },
            { x: 20, y: 40 },
          ],
          choiceAttributes: { category: "机动车道线", color: "黄色" },
        };
        const { x, y, width, height } = result;
        const geometry = { x, y, width, height };
        model.restore(createSequence([result]));
        const split = applyChoiceAttributes(
          { ...result, ...toggleSubLineSplit(result, 1) },
          LANE_LINE_CHOICE_FIELDS,
        );
        split.subLines![1]!.choiceAttributes.color = "白色";
        expect(
          model.updateGeometry(result.id, {
            ...geometry,
            choiceAttributes: split.choiceAttributes,
            subLines: split.subLines,
          }),
        ).toBe(true);
        expect(model.panelResults.value).toHaveLength(1);
        expect(model.results.value[0]?.choiceAttributes).not.toHaveProperty(
          "color",
        );
        model.updateGeometry(result.id, {
          ...geometry,
          points: [...result.points!].reverse(),
          subLines: reverseSubLines(split.subLines!),
        });
        const colors = () =>
          model.results.value[0]?.subLines?.map(
            (item) => item.choiceAttributes.color,
          );
        expect(colors()).toEqual(["白色", "黄色"]);
        model.undo();
        expect(colors()).toEqual(["黄色", "白色"]);
        const merged = removeSubLineVertex(model.results.value[0]!, 2);
        expect(merged.subLines).toBeUndefined();
        expect(merged.choiceAttributes?.color).toBe("黄色");
      });
    } finally {
      scope.stop();
    }
  });

  it.each([1, 3])(
    "仅删除当前第 %i 帧并保留其他帧、对象和全局标签，列表不补入跨帧选择",
    (deletedFrame) => {
      const scope = effectScope();
      scope.run(() => {
        const frame = ref(deletedFrame);
        const model = useAnnotationSequence(ref("sample-1"), frame);
        const track = {
          id: "track-1",
          keyframes: { 1: rectangle(10), 5: rectangle(60) },
          interpolated: { 3: rectangle(35) },
        };
        const other = {
          id: "track-2",
          keyframes: { 1: { ...rectangle(), id: "track-2" } },
          interpolated: {},
        };
        const globals = [{ ...rectangle(), id: "global", isGlobalTag: true }];
        model.restore({ tracks: [track, other], globals });
        model.selectedResultId.value = track.id;
        expect(model.deleteResult(track.id)).toBe(true);
        expect(model.results.value.some((item) => item.id === track.id)).toBe(
          false,
        );
        expect(
          model.panelResults.value.some((item) => item.id === track.id),
        ).toBe(false);
        expect(model.selectedResultId.value).toBe(track.id);
        expect(model.sequence.value.tracks[1]).toEqual(other);
        expect(model.sequence.value.globals).toEqual(globals);
        expect(model.sequence.value.tracks[0].keyframes[5]).toEqual(
          track.keyframes[5],
        );
        expect(
          deletedFrame === 1
            ? model.sequence.value.tracks[0].interpolated[3]
            : model.sequence.value.tracks[0].keyframes[1],
        ).toEqual(
          deletedFrame === 1 ? track.interpolated[3] : track.keyframes[1],
        );
        expect(model.deleteResult(track.id)).toBe(false);
        expect(model.history.value).toHaveLength(1);
        model.undo();
        expect(model.sequence.value.tracks[0]).toEqual(track);
        model.redo();
        expect(model.results.value.some((item) => item.id === track.id)).toBe(
          false,
        );
        frame.value = 5;
        expect(
          model.panelResults.value.some((item) => item.id === track.id),
        ).toBe(true);
      });
      scope.stop();
    },
  );
  it("删除对象的完整轨迹并清空选择，撤回恢复全部帧，恢复再次删除", () => {
    const scope = effectScope();
    scope.run(() => {
      const model = useSeededAnnotationSequence(ref("sample-1"), ref(1));
      const track = {
        id: "track-1",
        keyframes: { 1: rectangle(10), 5: rectangle(60) },
        interpolated: { 3: rectangle(35) },
      };
      model.restore({ globals: [], tracks: [track] });
      model.selectedResultId.value = "track-1";
      expect(model.deleteTrack("missing")).toBe(false);
      expect(model.history.value).toHaveLength(0);
      expect(model.deleteTrack("track-1")).toBe(true);
      expect(model.selectedResultId.value).toBeUndefined();
      expect(model.results.value).toEqual([]);
      expect(model.motionPaths.value).toEqual([]);
      model.undo();
      expect(model.sequence.value.tracks).toEqual([track]);
      model.redo();
      expect(model.sequence.value.tracks).toEqual([]);
    });
    scope.stop();
  });

  it("按对象连接全部帧中心并排序，同帧关键帧优先，不修改输入", () => {
    const track: AnnotationTrack = {
      id: "track-1",
      keyframes: { 16: rectangle(60), 1: rectangle(10), 9: rectangle(40) },
      interpolated: { 9: rectangle(99), 3: rectangle(20), 2: rectangle(15) },
    };
    const paths = projectMotionPaths({
      tracks: [
        track,
        {
          id: "track-2",
          keyframes: {
            1: { ...rectangle(20), id: "track-2" },
            16: { ...rectangle(80), id: "track-2" },
          },
          interpolated: {},
        },
      ],
      globals: [{ ...rectangle(), isGlobalTag: true }],
    });
    expect(paths).toEqual([
      {
        id: "track-1",
        points: [
          { frame: 1, x: 15, y: 30 },
          { frame: 2, x: 20, y: 30 },
          { frame: 3, x: 25, y: 30 },
          { frame: 9, x: 45, y: 30 },
          { frame: 16, x: 65, y: 30 },
        ],
      },
      {
        id: "track-2",
        points: [
          { frame: 1, x: 25, y: 30 },
          { frame: 16, x: 85, y: 30 },
        ],
      },
    ]);
    expect(track.interpolated[9].x).toBe(99);
    expect(track.keyframes[9].x).toBe(40);
  });

  it("隐藏、全局、无效坐标及不足两帧不生成轨迹", () => {
    const track: AnnotationTrack = {
      id: "track-1",
      keyframes: {
        1: rectangle(),
        2: { ...rectangle(), visible: false },
        3: { ...rectangle(), isGlobalTag: true },
        4: rectangle(Number.NaN),
      },
      interpolated: {},
    };
    expect(projectMotionPaths({ tracks: [track], globals: [] })).toEqual([]);
    expect(projectMotionPaths({ tracks: [], globals: [] })).toEqual([]);
  });

  it("中心点使用实际几何，点和立体框不会采用点击热区中心", () => {
    expect(annotationCenter(rectangle())).toEqual({ x: 15, y: 30 });
    expect(
      annotationCenter({
        ...rectangle(),
        shape: "point",
        points: [{ x: 2, y: 3 }],
      }),
    ).toEqual({ x: 2, y: 3 });
    for (const shape of ["polygon", "line", "skeleton"] as const) {
      expect(
        annotationCenter({
          ...rectangle(),
          shape,
          points: [
            { x: 2, y: 3 },
            { x: 20, y: 13 },
          ],
        }),
      ).toEqual({ x: 11, y: 8 });
    }
    expect(
      annotationCenter({
        ...rectangle(),
        shape: "cuboid",
        points: [
          { x: 10, y: 20 },
          { x: 30, y: 40 },
        ],
        depthOffset: { x: 10, y: -10 },
      }),
    ).toEqual({ x: 25, y: 25 });
  });
});

describe("annotation track interpolation", () => {
  it.each(["mask", "polygon"] as const)(
    "%s 即使有兼容关键帧也不插值或修改已有数据",
    (shape) => {
      const result = {
        ...rectangle(),
        shape,
        points:
          shape === "polygon"
            ? [
                { x: 10, y: 20 },
                { x: 20, y: 20 },
                { x: 15, y: 40 },
              ]
            : undefined,
        mask:
          shape === "mask"
            ? encodeMask(new Uint8Array([1, 0, 0, 0]), 2, 2)
            : undefined,
      };
      const track = {
        id: result.id,
        keyframes: { 1: result, 3: { ...result, x: 20 } },
        interpolated: {},
      };
      expect(canInterpolateTrack(track)).toBe(false);
      expect(interpolateTrack(track)).toBe(track);
      expect(track.interpolated).toEqual({});
    },
  );

  it("仅填充相邻关键帧之间的几何，保留手工帧且不外推", () => {
    const track: AnnotationTrack = {
      id: "track-1",
      keyframes: {
        3: rectangle(10),
        7: { ...rectangle(30), width: 30 },
        9: rectangle(50),
      },
      interpolated: { 1: rectangle(99) },
    };
    const next = interpolateTrack(track);
    expect(next.keyframes).toBe(track.keyframes);
    expect(Object.keys(next.interpolated)).toEqual(["1", "4", "5", "6", "8"]);
    expect(next.interpolated[1]).toBe(track.interpolated[1]);
    expect(next.interpolated[5]).toMatchObject({ x: 20, width: 20 });
    expect(next.interpolated[8].x).toBe(40);
    expect(track.interpolated[1].x).toBe(99);
    expect(projectSequence({ tracks: [next], globals: [] }, 5)[0].x).toBe(20);
    expect(projectSequence({ tracks: [next], globals: [] }, 10)).toEqual([]);
  });

  it("点、线、骨骼和立体框按相同索引插值顶点和深度", () => {
    for (const shape of ["point", "line", "skeleton", "cuboid"] as const) {
      const left = {
        ...rectangle(),
        shape,
        points: [
          { x: 0, y: 10 },
          { x: 10, y: 20 },
        ],
        depthOffset: { x: 2, y: 4 },
      };
      const right = {
        ...left,
        points: [
          { x: 20, y: 30 },
          { x: 30, y: 40 },
        ],
        depthOffset: { x: 6, y: 8 },
      };
      const next = interpolateTrack({
        id: left.id,
        keyframes: { 1: left, 3: right },
        interpolated: {},
      });
      expect(next.interpolated[2].points).toEqual([
        { x: 10, y: 20 },
        { x: 20, y: 30 },
      ]);
      expect(next.interpolated[2].depthOffset).toEqual({ x: 4, y: 6 });
    }
  });

  it("单关键帧、不同类型或不同顶点数不执行插值", () => {
    const left = rectangle();
    expect(
      canInterpolateTrack({
        id: left.id,
        keyframes: { 1: left },
        interpolated: {},
      }),
    ).toBe(false);
    for (const right of [
      { ...left, shape: "point" as const },
      { ...left, points: [{ x: 1, y: 1 }] },
    ]) {
      const track = {
        id: left.id,
        keyframes: { 1: left, 3: right },
        interpolated: {},
      };
      expect(canInterpolateTrack(track)).toBe(false);
      expect(interpolateTrack(track)).toBe(track);
    }
  });
});

describe("annotation sequence session", () => {
  it("骨骼点状态只编辑当前帧，保留其他帧和拓扑，撤销恢复不串对象", () => {
    const scope = effectScope();
    scope.run(() => {
      const frame = ref(1);
      const model = useAnnotationSequence(ref("sample-1"), frame);
      const source: ImageAnnotationResult = {
        ...rectangle(),
        shape: "skeleton",
        skeleton: {
          labelId: "body",
          color: "#ff0000",
          points: [{ id: "head", name: "头", color: "#ff0000" }],
          edges: [],
        },
        skeletonPointStates: { head: "visible" },
      };
      model.restore({
        globals: [],
        tracks: [
          {
            id: source.id,
            keyframes: { 1: source, 2: { ...source, x: 50 } },
            interpolated: {},
          },
        ],
      });
      expect(
        model.updateFrameAttributes(source.id, {
          skeletonPointStates: { head: "occluded" },
        }),
      ).toBe(true);
      const track = () => model.sequence.value.tracks[0];
      expect(track().keyframes[1].skeletonPointStates).toEqual({
        head: "occluded",
      });
      expect(track().keyframes[2].skeletonPointStates).toEqual({
        head: "visible",
      });
      expect(track().keyframes[1].skeleton).toEqual(source.skeleton);
      model.undo();
      expect(track().keyframes[1].skeletonPointStates).toEqual({
        head: "visible",
      });
      model.redo();
      expect(track().keyframes[1].skeletonPointStates).toEqual({
        head: "occluded",
      });
      frame.value = 2;
      expect(
        model.results.value.find((result) => result.id === source.id)
          ?.skeletonPointStates,
      ).toEqual({ head: "visible" });
    });
    scope.stop();
  });
  it.each(["mask", "polygon"] as const)(
    "%s 连续帧重绘保留对象身份、独立几何和属性，不插帧，支持撤回保存及单帧删除",
    (shape) => {
      const scope = effectScope();
      scope.run(() => {
        const frame = ref(1);
        const model = useAnnotationSequence(ref("manual-frames"), frame);
        model.restore({ globals: [], tracks: [] });
        const input = {
          ...rectangle(),
          label: "小轿车",
          labelName: "目标A",
          occlusion: "部分遮挡" as const,
          shape,
          points:
            shape === "polygon"
              ? [
                  { x: 10, y: 20 },
                  { x: 20, y: 20 },
                  { x: 15, y: 40 },
                ]
              : undefined,
          mask:
            shape === "mask"
              ? encodeMask(new Uint8Array([1, 0, 0, 0]), 2, 2)
              : undefined,
        };
        const first = model.createResult(input)!;
        frame.value = 2;
        expect(model.results.value).toEqual([]);
        expect(model.selectedResultId.value).toBe(first.id);
        const nextInput = {
          ...input,
          x: 30,
          labelName: undefined,
          occlusion: undefined,
          // 各帧独立绘制，多边形可增加顶点，Mask 不复制上一帧像素。
          points:
            shape === "polygon"
              ? [
                  { x: 30, y: 20 },
                  { x: 40, y: 20 },
                  { x: 40, y: 40 },
                  { x: 30, y: 40 },
                ]
              : undefined,
          mask:
            shape === "mask"
              ? encodeMask(new Uint8Array([0, 0, 0, 1]), 2, 2)
              : undefined,
        };
        expect(model.createResult(nextInput)).toMatchObject({
          id: first.id,
          order: first.order,
          labelName: "目标A",
          occlusion: "部分遮挡",
          x: 30,
          points: nextInput.points,
          mask: nextInput.mask,
        });
        expect(model.sequence.value.tracks).toHaveLength(1);
        expect(model.sequence.value.tracks[0].keyframes[1]).toEqual(first);
        expect(model.keyframes.value).toEqual([1, 2]);
        expect(model.canInterpolate.value).toBe(false);
        const historyCount = model.history.value.length;
        model.interpolate();
        expect(model.history.value).toHaveLength(historyCount);
        expect(model.interpolatedFrames.value).toEqual([]);
        model.undo();
        expect(model.results.value).toEqual([]);
        expect(model.keyframes.value).toEqual([1]);
        model.redo();
        expect(model.results.value[0].id).toBe(first.id);
        // 保存后重新装载仍保持同一条多帧轨迹，缺失帧不自动补齐。
        model.restore(model.sequence.value);
        model.selectedResultId.value = first.id;
        frame.value = 3;
        expect(model.results.value).toEqual([]);
        frame.value = 2;
        expect(model.deleteResult(first.id)).toBe(true);
        expect(model.sequence.value.tracks[0].keyframes[1]).toEqual(first);
        expect(model.results.value).toEqual([]);
        model.undo();
        expect(model.results.value[0].id).toBe(first.id);
      });
      scope.stop();
    },
  );

  it("Mask 新帧关联时覆盖当前帧其他对象，与原轨迹作为一次操作撤回", () => {
    const scope = effectScope();
    scope.run(() => {
      const frame = ref(2);
      const model = useAnnotationSequence(ref("mask-overwrite"), frame);
      const result = {
        ...rectangle(),
        label: "小轿车",
        shape: "mask" as const,
        mask: encodeMask(new Uint8Array([1, 0, 0, 0]), 2, 2),
      };
      const other = { ...result, id: "other", order: 2 };
      const saved: AnnotationSequence = {
        globals: [],
        tracks: [
          { id: result.id, keyframes: { 1: result }, interpolated: {} },
          { id: other.id, keyframes: { 2: other, 3: other }, interpolated: {} },
        ],
      };
      model.restore(saved);
      model.selectedResultId.value = result.id;
      expect(model.createResult(result)?.id).toBe(result.id);
      expect(model.results.value.map((item) => item.id)).toEqual([result.id]);
      expect(model.sequence.value.tracks[1].keyframes[3]).toEqual(other);
      expect(model.history.value).toHaveLength(1);
      model.undo();
      expect(model.sequence.value).toEqual(saved);
      model.redo();
      expect(model.results.value.map((item) => item.id)).toEqual([result.id]);
    });
    scope.stop();
  });

  it.each([false, true])(
    "中间插帧拖动后保留其他插帧，重新插帧保留关键帧与选择（预先标记：%s）",
    (markBeforeMove) => {
      const scope = effectScope();
      const frame = ref(1);
      const state = scope.run(() =>
        useAnnotationSequence(ref("sample-1"), frame),
      )!;
      try {
        const first = rectangle(10);
        const last = { ...rectangle(70), width: 22 };
        const other = { ...rectangle(25), id: "other" };
        state.restore({
          globals: [],
          tracks: [
            {
              id: first.id,
              keyframes: { 1: first, 7: last },
              interpolated: {},
            },
            { id: other.id, keyframes: { 1: other }, interpolated: {} },
          ],
        });
        state.selectedResultId.value = first.id;
        state.interpolate();
        const original = JSON.parse(JSON.stringify(state.sequence.value));
        frame.value = 4;
        if (markBeforeMove) state.setKeyframe(true);
        state.updateGeometry(first.id, { x: 52, y: 32, width: 28, height: 24 });
        const moved = JSON.parse(JSON.stringify(state.sequence.value));
        expect(state.keyframes.value).toEqual([1, 4, 7]);
        expect(state.interpolatedFrames.value).toEqual([2, 3, 5, 6]);
        for (const index of [2, 3, 5, 6]) {
          expect(state.sequence.value.tracks[0].interpolated[index]).toEqual(
            original.tracks[0].interpolated[index],
          );
        }
        expect(state.motionPaths.value[0].points).toHaveLength(7);
        const historyLength = state.history.value.length;
        state.interpolate();
        expect(state.history.value).toHaveLength(historyLength + 1);
        expect(state.sequence.value.tracks[0].keyframes).toEqual(
          moved.tracks[0].keyframes,
        );
        expect(state.sequence.value.tracks[1]).toEqual(original.tracks[1]);
        expect(state.sequence.value.tracks[0].interpolated[2].x).toBe(24);
        expect(state.sequence.value.tracks[0].interpolated[5].x).toBe(58);
        expect(state.sequence.value.tracks[0].interpolated[2].width).toBe(16);
        expect(state.selectedResultId.value).toBe(first.id);
        expect(state.selectedResult.value?.x).toBe(52);
        expect(frame.value).toBe(4);
        const recalculated = JSON.parse(JSON.stringify(state.sequence.value));
        state.undo();
        expect(state.sequence.value).toEqual(moved);
        expect(state.selectedResultId.value).toBe(first.id);
        state.redo();
        expect(state.sequence.value).toEqual(recalculated);
        // 再次插帧及切到非关键帧插帧都不改变选中轨迹或关键帧。
        frame.value = 3;
        state.interpolate();
        state.interpolate();
        expect(state.sequence.value).toEqual(recalculated);
        expect(state.selectedResultId.value).toBe(first.id);
        expect(state.isKeyframe.value).toBe(false);
        state.restore(recalculated);
        frame.value = 4;
        expect(state.sequence.value).toEqual(recalculated);
        expect(
          state.results.value.find((result) => result.id === first.id)?.x,
        ).toBe(52);
      } finally {
        scope.stop();
      }
    },
  );

  it("重绘插帧只替换当前帧，移动端点也保留原插帧直至主动重算", () => {
    const scope = effectScope();
    const frame = ref(1);
    const state = scope.run(() =>
      useAnnotationSequence(ref("sample-1"), frame),
    )!;
    try {
      const first = rectangle(10);
      state.restore({
        globals: [],
        tracks: [
          {
            id: first.id,
            keyframes: { 1: first, 7: rectangle(70) },
            interpolated: {},
          },
        ],
      });
      state.selectedResultId.value = first.id;
      state.interpolate();
      const before = JSON.parse(JSON.stringify(state.sequence.value));
      frame.value = 4;
      state.createResult(rectangle(52));
      expect(state.keyframes.value).toEqual([1, 4, 7]);
      expect(state.interpolatedFrames.value).toEqual([2, 3, 5, 6]);
      for (const index of [2, 3, 5, 6]) {
        expect(state.sequence.value.tracks[0].interpolated[index]).toEqual(
          before.tracks[0].interpolated[index],
        );
      }
      frame.value = 1;
      state.updateGeometry(first.id, { x: 4, y: 20, width: 10, height: 20 });
      expect(state.sequence.value.tracks[0].interpolated[2].x).toBe(20);
      state.interpolate();
      expect(state.sequence.value.tracks[0].interpolated[2].x).toBe(20);
      expect(state.sequence.value.tracks[0].interpolated[3].x).toBe(36);
      expect(state.selectedResultId.value).toBe(first.id);
      state.undo();
      expect(state.sequence.value.tracks[0].interpolated[3].x).toBe(30);
    } finally {
      scope.stop();
    }
  });

  it("清除全部帧并重置全局标签，撤回恢复原轨迹及属性，重复清除不增加历史", () => {
    const scope = effectScope();
    scope.run(() => {
      const frame = ref(9);
      const state = useAnnotationSequence(ref("sample-1"), frame);
      const initial = createSequence(createImageAnnotationTestResults());
      initial.tracks[0].keyframes[9] = {
        ...initial.tracks[0].keyframes[1],
        x: 60,
      };
      initial.tracks[0].interpolated[5] = {
        ...initial.tracks[0].keyframes[1],
        x: 40,
      };
      initial.globals[0].customText1 = "晴天";
      state.restore(initial);
      state.selectedResultId.value = initial.tracks[0].id;
      state.clearResults();
      expect(state.sequence.value).toEqual(
        createSequence(createInitialImageAnnotationResults()),
      );
      expect(state.selectedResultId.value).toBeUndefined();
      expect(state.history.value).toHaveLength(1);
      state.clearResults();
      expect(state.history.value).toHaveLength(1);
      state.undo();
      expect(state.sequence.value).toEqual(initial);
      state.redo();
      expect(state.sequence.value.tracks).toEqual([]);
    });
    scope.stop();
  });

  it("几何拖拽只写当前帧，编辑插值帧成为关键帧，一次撤回恢复全部状态", () => {
    const scope = effectScope();
    const frame = ref(1);
    const state = scope.run(() =>
      useSeededAnnotationSequence(ref("sample-1"), frame),
    )!;
    try {
      state.selectedResultId.value = "result-1";
      const first = state.results.value.find((item) => item.id === "result-1")!;
      frame.value = 3;
      state.createResult({ ...first, x: 40 });
      const third = state.results.value.find((item) => item.id === "result-1")!;
      state.interpolate();
      frame.value = 2;
      const second = state.results.value.find(
        (item) => item.id === "result-1",
      )!;
      const historyLength = state.history.value.length;
      expect(state.isKeyframe.value).toBe(false);
      expect(
        state.updateGeometry("result-1", {
          x: 30,
          y: 35,
          width: 25,
          height: 15,
        }),
      ).toBe(true);
      expect(state.history.value).toHaveLength(historyLength + 1);
      expect(
        state.motionPaths.value[0].points.find((point) => point.frame === 2),
      ).toEqual({ frame: 2, x: 42.5, y: 42.5 });
      expect(state.isKeyframe.value).toBe(true);
      expect(
        state.results.value.find((item) => item.id === "result-1"),
      ).toMatchObject({
        x: 30,
        y: 35,
        width: 25,
        height: 15,
        label: first.label,
      });
      frame.value = 1;
      expect(
        state.results.value.find((item) => item.id === "result-1"),
      ).toEqual(first);
      frame.value = 3;
      expect(
        state.results.value.find((item) => item.id === "result-1"),
      ).toEqual(third);
      frame.value = 2;
      state.undo();
      expect(state.isKeyframe.value).toBe(false);
      expect(
        state.motionPaths.value[0].points.find((point) => point.frame === 2),
      ).toEqual({ frame: 2, ...annotationCenter(second) });
      expect(
        state.results.value.find((item) => item.id === "result-1"),
      ).toEqual(second);
      state.redo();
      expect(state.isKeyframe.value).toBe(true);
      expect(
        state.results.value.find((item) => item.id === "result-1")?.x,
      ).toBe(30);
      frame.value = 4;
      const length = state.history.value.length;
      expect(
        state.updateGeometry("result-1", {
          x: 30,
          y: 35,
          width: 25,
          height: 15,
        }),
      ).toBe(false);
      expect(state.history.value).toHaveLength(length);
    } finally {
      scope.stop();
    }
  });

  it("关键帧标记切换保留几何与对象，支持撤回恢复，空帧不创建标注", () => {
    const scope = effectScope();
    const frame = ref(1);
    const state = scope.run(() =>
      useSeededAnnotationSequence(ref("sample-1"), frame),
    )!;
    try {
      state.selectedResultId.value = "result-1";
      const geometry = state.results.value.find(
        (item) => item.id === "result-1",
      );
      expect(state.isKeyframe.value).toBe(true);
      state.setKeyframe(false);
      expect(state.isKeyframe.value).toBe(false);
      expect(
        state.results.value.find((item) => item.id === "result-1"),
      ).toEqual(geometry);
      frame.value = 2;
      expect(state.selectedResult.value?.id).toBe("result-1");
      expect(state.canToggleKeyframe.value).toBe(false);
      state.setKeyframe(true);
      expect(state.history.value).toHaveLength(1);
      frame.value = 1;
      state.undo();
      expect(state.isKeyframe.value).toBe(true);
      state.redo();
      expect(state.isKeyframe.value).toBe(false);
      state.setKeyframe(true);
      expect(state.isKeyframe.value).toBe(true);
      expect(state.interpolatedFrames.value).toEqual([]);
    } finally {
      scope.stop();
    }
  });
  it("切帧保留选中，新帧绘制关联同一对象，插帧可撤回恢复", () => {
    const scope = effectScope();
    const frame = ref(1);
    const state = scope.run(() =>
      useSeededAnnotationSequence(ref("sample-1"), frame),
    )!;
    try {
      state.selectedResultId.value = "result-1";
      state.updateResult("result-1", {
        label: "小轿车",
        occlusion: "大部分遮挡",
        licensePlate: "浙A12345",
        openDoors: ["右后门"],
      });
      frame.value = 3;
      expect(state.selectedResult.value?.id).toBe("result-1");
      expect(
        state.results.value.some((result) => result.id === "result-1"),
      ).toBe(false);
      const next = state.createResult(rectangle(42));
      expect(next).toMatchObject({
        id: "result-1",
        order: 1,
        occlusion: "大部分遮挡",
        licensePlate: "浙A12345",
        openDoors: ["右后门"],
      });
      expect(state.keyframes.value).toEqual([1, 3]);
      expect(state.canInterpolate.value).toBe(true);
      state.interpolate();
      expect(state.interpolatedFrames.value).toEqual([2]);
      frame.value = 2;
      expect(
        state.results.value.find((result) => result.id === "result-1")?.x,
      ).toBe(32);
      state.undo();
      expect(state.interpolatedFrames.value).toEqual([]);
      state.redo();
      expect(state.interpolatedFrames.value).toEqual([2]);
      // 手工重绘只提升当前帧，不改动其他关键帧；此例已无剩余插帧。
      state.createResult(rectangle(50));
      expect(state.keyframes.value).toEqual([1, 2, 3]);
      expect(state.interpolatedFrames.value).toEqual([]);
    } finally {
      scope.stop();
    }
  });

  it("同帧新建为独立对象，不同样本隔离，切回保留原标注历史", () => {
    const scope = effectScope();
    const sampleId = ref("sample-1");
    const frame = ref(1);
    const state = scope.run(() =>
      useSeededAnnotationSequence(sampleId, frame),
    )!;
    try {
      state.selectedResultId.value = "result-1";
      const newObject = state.createResult(rectangle())!;
      expect(newObject.id).not.toBe("result-1");
      expect(newObject.occlusion).toBe("无遮挡");
      const count = state.results.value.length;
      sampleId.value = "sample-2";
      expect(state.selectedResultId.value).toBeUndefined();
      expect(state.results.value.length).toBe(
        createInitialImageAnnotationResults().length,
      );
      sampleId.value = "sample-1";
      expect(state.results.value.length).toBe(count);
      state.undo();
      expect(
        state.results.value.some((result) => result.id === newObject.id),
      ).toBe(false);
    } finally {
      scope.stop();
    }
  });

  it("不兼容绘制不污染选中对象，批量可见性是一条撤回记录", () => {
    const scope = effectScope();
    const frame = ref(2);
    const state = scope.run(() =>
      useSeededAnnotationSequence(ref("sample-1"), frame),
    )!;
    try {
      state.selectedResultId.value = "result-1";
      expect(
        state.createResult({
          ...rectangle(),
          shape: "point",
          points: [{ x: 0, y: 0 }],
        }),
      ).toBeUndefined();
      expect(state.keyframes.value).toEqual([1]);
      expect(state.history.value).toHaveLength(0);
      frame.value = 1;
      state.updateGroupVisibility("车辆", false);
      expect(
        state.results.value
          .filter((result) => result.label === "车辆")
          .every((result) => !result.visible),
      ).toBe(true);
      expect(state.history.value).toHaveLength(1);
      state.undo();
      expect(state.results.value.every((result) => result.visible)).toBe(true);
    } finally {
      scope.stop();
    }
  });
});
