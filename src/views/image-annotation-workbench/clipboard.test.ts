import { createApp, effectScope, h, nextTick, reactive, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import utils from "@/utils";
import { decodeMask, encodeMask, maskBounds } from "./mask";
import { useAnnotationSequence } from "./useAnnotationSequence";
import { positionPastedResult, useAnnotationPaste } from "./useAnnotationPaste";
import type { ImageAnnotationResult } from "./types";

/** 固定属性与轮廓，验证粘贴身份与数据独立性。 */
function object(
  shape: "rectangle" | "polygon" | "mask" = "rectangle",
): ImageAnnotationResult {
  const mask =
    shape === "mask"
      ? encodeMask(
          new Uint8Array([0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]),
          4,
          4,
        )
      : undefined;
  return {
    id: "source",
    label: "小轿车",
    labelName: "我的车",
    order: 1,
    x: 10,
    y: 20,
    width: 20,
    height: 30,
    visible: true,
    isAiSuggestion: true,
    shape,
    openDoors: ["左前门"],
    occlusion: "部分遮挡",
    licensePlate: "京A12345",
    points:
      shape === "polygon"
        ? [
            { x: 10, y: 20 },
            { x: 30, y: 20 },
            { x: 20, y: 50 },
          ]
        : undefined,
    mask,
    ...(mask ? maskBounds(mask) : {}),
  };
}

describe("2D clipboard", () => {
  it.each(["rectangle", "polygon", "mask"] as const)(
    "%s 同帧复制新建身份，跨帧复用源身份，撤回保留其余帧",
    (shape) => {
      const scope = effectScope();
      scope.run(() => {
        const frame = ref(1);
        const model = useAnnotationSequence(ref("copy-test"), frame);
        const source = object(shape);
        model.restore({
          globals: [],
          tracks: [
            { id: source.id, keyframes: { 1: source }, interpolated: {} },
          ],
        });
        const copy = utils.cloneDeep(source);
        const same = model.pasteResult(
          positionPastedResult(copy, { x: 80, y: 80 })!,
        )!;
        expect(same.id).not.toBe(source.id);
        expect(same.order).toBe(2);
        expect(same.labelName).toBeUndefined();
        expect(same.isAiSuggestion).toBe(false);
        expect(same.openDoors).toEqual(source.openDoors);
        expect(same.openDoors).not.toBe(copy.openDoors);
        expect(model.history.value).toHaveLength(1);
        model.undo();
        expect(model.results.value).toEqual([source]);
        model.redo();
        expect(model.results.value.map((item) => item.id)).toContain(same.id);
        frame.value = 3;
        // 即使当前选中其他对象，也按复制快照的身份关联原轨迹。
        model.selectedResultId.value = same.id;
        const next = model.pasteResult(
          positionPastedResult(copy, { x: 40, y: 40 })!,
        )!;
        expect(next.id).toBe(source.id);
        expect(next.labelName).toBe(source.labelName);
        expect(next.order).toBe(source.order);
        expect(model.keyframes.value).toEqual([1, 3]);
        expect(model.sequence.value.tracks[0].keyframes[1]).toEqual(source);
        const saved = utils.cloneDeep(model.sequence.value);
        model.undo();
        expect(model.results.value).toEqual([]);
        expect(model.sequence.value.tracks[0].keyframes[1]).toEqual(source);
        model.redo();
        expect(model.sequence.value).toEqual(saved);
        model.restore(saved);
        expect(model.results.value[0].id).toBe(source.id);
        if (shape !== "rectangle")
          expect(model.canInterpolate.value).toBe(false);
      });
      scope.stop();
    },
  );

  it("隐藏结果仍占用身份，复制快照和原对象属性互不影响，全局标签不能粘贴", () => {
    const scope = effectScope();
    scope.run(() => {
      const model = useAnnotationSequence(ref("hidden-copy"), ref(1));
      const source = object();
      model.restore({
        globals: [],
        tracks: [
          {
            id: source.id,
            keyframes: { 1: { ...source, visible: false } },
            interpolated: {},
          },
        ],
      });
      const copy = utils.cloneDeep(source);
      model.updateResult(source.id, { licensePlate: "已变更", openDoors: [] });
      const placed = model.pasteResult(copy)!;
      expect(placed.id).not.toBe(source.id);
      expect(placed.visible).toBe(true);
      expect(placed.licensePlate).toBe("京A12345");
      expect(placed.openDoors).toEqual(["左前门"]);
      const count = model.history.value.length;
      expect(
        model.pasteResult({ ...source, isGlobalTag: true }),
      ).toBeUndefined();
      expect(model.history.value).toHaveLength(count);
    });
    scope.stop();
  });

  it("平移保持矩形大小、多边形拓扑和Mask像素数，并限制边界", () => {
    const rectangle = positionPastedResult(object(), { x: 100, y: 100 })!;
    expect(rectangle).toMatchObject({ x: 80, y: 70, width: 20, height: 30 });
    const polygon = positionPastedResult(object("polygon"), { x: 0, y: 0 })!;
    expect(polygon.points).toEqual([
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 10, y: 30 },
    ]);
    const source = object("mask");
    const moved = positionPastedResult(source, { x: 100, y: 100 })!;
    expect(decodeMask(moved.mask!).filter(Boolean)).toHaveLength(3);
    expect(moved.width).toBe(source.width);
    expect(moved.height).toBe(source.height);
    expect(moved.x + moved.width).toBeLessThanOrEqual(100);
    expect(moved.y + moved.height).toBeLessThanOrEqual(100);
    expect(
      positionPastedResult({ ...object(), width: 101 }, { x: 50, y: 50 }),
    ).toBeUndefined();
  });

  it("Mask粘贴覆盖与新结果是一次历史操作，撤销恢复双方", () => {
    const scope = effectScope();
    scope.run(() => {
      const model = useAnnotationSequence(ref("mask-copy"), ref(1));
      const source = object("mask");
      const original = {
        globals: [],
        tracks: [{ id: source.id, keyframes: { 1: source }, interpolated: {} }],
      };
      model.restore(original);
      const pasted = model.pasteResult(source)!;
      expect(model.results.value.map((item) => item.id)).toEqual([pasted.id]);
      expect(model.history.value).toHaveLength(1);
      model.undo();
      expect(model.sequence.value).toEqual(original);
      model.redo();
      expect(model.results.value.map((item) => item.id)).toEqual([pasted.id]);
    });
    scope.stop();
  });

  it("预览不提交，左键才落盘，切帧/加载/工具/审核及失焦均取消", async () => {
    const props = reactive({
      tool: "move",
      frame: 1,
      readonly: false,
      loading: false,
      loadFailed: false,
      imageUrl: "a",
    });
    const viewport = document.createElement("div");
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 200,
      bottom: 100,
      width: 200,
      height: 100,
    } as DOMRect);
    const commit = vi.fn();
    let paste!: ReturnType<typeof useAnnotationPaste>;
    const app = createApp({
      setup() {
        paste = useAnnotationPaste(props, ref(viewport), commit);
        return () => h("div");
      },
    });
    const root = document.createElement("div");
    app.mount(root);
    try {
      paste.move({ clientX: 100, clientY: 50 });
      paste.start(object());
      expect(paste.preview.value).toMatchObject({ x: 40, y: 35 });
      expect(commit).not.toHaveBeenCalled();
      expect(paste.cancel()).toBe(true);
      expect(paste.preview.value).toBeUndefined();
      for (const mutate of [
        () => props.frame++,
        () => (props.tool = "polygon"),
        () => (props.imageUrl = "b"),
        () => (props.readonly = true),
        () => (props.loading = true),
      ]) {
        paste.start(object());
        mutate();
        await nextTick();
        expect(paste.active.value).toBe(false);
        props.readonly = false;
        props.loading = false;
        await nextTick();
      }
      paste.start(object());
      window.dispatchEvent(new Event("blur"));
      expect(paste.active.value).toBe(false);
      paste.start(object());
      const event = {
        clientX: 100,
        clientY: 50,
        button: 2,
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
      } as unknown as PointerEvent;
      paste.place(event);
      expect(commit).not.toHaveBeenCalled();
      paste.place({ ...event, button: 0 });
      expect(commit).toHaveBeenCalledTimes(1);
      expect(paste.active.value).toBe(false);
    } finally {
      app.unmount();
    }
  });
});
