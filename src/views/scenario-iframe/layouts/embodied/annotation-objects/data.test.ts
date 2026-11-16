import { expect, it, vi } from "vitest";
import { AnnotationObjects } from "./data";
import { relationOptions } from "./relations";
import { collectObjects } from "./collection";
import type { ObjectRecord } from "./types";
import { validateObjects } from "./validation";

vi.mock("@/utils", async () => ({
  default: (await import("@/utils/lodash")).lodashUtils,
}));

/** 同时用于初始化和绘图快照，绘制 JSON 对面板保持不透明。 */
function saved(id: number, frameId = id, source = "HUMAN") {
  return {
    id,
    name: `item ${id}`,
    labelId: 10,
    trackId: null,
    source,
    reviewAction: source === "HUMAN" ? "ADD" : null,
    labelAttributes: { color: "red", _meta: { time: frameId / 10, frameId } },
    classAttributes: { frontObject: { opaque: [id, 2] } },
  };
}
/** 场景沿用公共 syncAnnotations 封装，不绕开 SDK 的载荷规范。 */
function sync(...entries: ReturnType<typeof saved>[]) {
  return {
    action: "sync",
    annotations: entries.map((item) => ({
      annotationId: String(item.id),
      annotationName: item.name,
      annotation: item,
    })),
  };
}
it("buffers drawing before init, preserves local forms on echoed snapshots and filters inclusively", () => {
  const data = new AnnotationObjects();
  data.sync(sync(saved(1), saved(2)));
  expect(data.ready).toBe(false);
  data.initialize({
    FRAME: [
      { frameId: 1, objects: [saved(1)] },
      { frameId: 2, objects: [saved(2)] },
    ],
  });
  data.edit("1", { values: { color: "blue" }, name: "renamed" });
  const moved = saved(1);
  moved.classAttributes.frontObject.opaque = [9, 9];
  data.sync(sync(moved, saved(2)));
  expect(data.items()[0]).toMatchObject({
    name: "renamed",
    values: { color: "blue" },
  });
  expect(data.items()[0]?.annotations[0]?.drawing.classAttributes).toEqual(
    moved.classAttributes,
  );
  expect(
    data.visible({ start: 0.1, end: 0.1 }).map((item) => item.key),
  ).toEqual(["1"]);
  expect(data.nameIssue("2", " renamed ")).toBe("duplicate");
  data.selectLabel("1", 20);
  expect(data.items()[0]).toMatchObject({
    labelId: 20,
    name: "renamed",
    values: {},
    meta: { time: 0.1, frameId: 1 },
    trackId: null,
  });
});
it("applies single annotation changes without removing unrelated history", () => {
  const data = new AnnotationObjects();
  data.initialize({ FRAME: [{ frameId: 1, objects: [saved(1), saved(2)] }] });
  const annotation = { annotationId: "3", annotation: saved(3) };
  expect(data.sync({ action: "add", annotation })).toBe(true);
  expect(data.items().map((item) => item.key)).toEqual(["1", "2", "3"]);
  const moved = saved(3);
  moved.labelAttributes._meta.time = 9;
  expect(
    data.sync({
      action: "update",
      annotation: { ...annotation, annotation: moved },
    }),
  ).toBe(true);
  expect(data.items()[2]?.meta.time).toBe(9);
  expect(
    data.sync({ action: "delete", annotation: { annotationId: "3" } }),
  ).toBe(true);
  expect(data.items().map((item) => item.key)).toEqual(["1", "2"]);
});
it("replays early incremental changes in order and ignores repeated deletes", () => {
  const data = new AnnotationObjects();
  const annotation = { annotationId: "3", annotation: saved(3) };
  data.sync({ action: "add", annotation });
  data.sync({ action: "add", annotation });
  data.sync({ action: "delete", annotation: { annotationId: "1" } });
  data.initialize({ FRAME: [{ frameId: 1, objects: [saved(1), saved(2)] }] });
  expect(data.items().map((item) => item.key)).toEqual(["2", "3"]);
  data.sync({ action: "delete", annotation: { annotationId: "1" } });
  expect(data.items().map((item) => item.key)).toEqual(["2", "3"]);
  expect(
    data.sync({
      action: "update",
      annotation: { ...annotation, annotationId: "missing" },
    }),
  ).toBe(false);
  expect(data.items()).toHaveLength(2);
});
it("deduplicates track candidates, excludes occupied frames, copies once and detaches", () => {
  const data = new AnnotationObjects();
  const one = saved(1);
  const two = saved(2);
  const three = saved(3);
  const sameFrame = saved(4, 3);
  data.initialize({
    FRAME: [
      { frameId: 1, objects: [one] },
      { frameId: 2, objects: [two] },
      { frameId: 3, objects: [three, sameFrame] },
    ],
  });
  expect(data.associate("2", "1")).toBe(true);
  data.edit("2", { values: { color: "blue" } });
  expect(data.items()[0]?.values.color).toBe("red");
  const current = data.items().find((item) => item.key === "3")!;
  expect(relationOptions(data.items(), current)).toHaveLength(1);
  expect(data.associate("3", "1")).toBe(true);
  const fourth = data.items().find((item) => item.key === "4")!;
  expect(relationOptions(data.items(), fourth)).toEqual([]);
  expect(data.associate("4", "1")).toBe(false);
  const track = data.items()[0]?.trackId;
  data.associate("3", null);
  expect(data.items().find((item) => item.key === "3")?.trackId).not.toBe(
    track,
  );
});
it("collects all frames, uses baseline identities, omits HUMAN deletions and marks MODEL deletions", () => {
  const data = new AnnotationObjects();
  data.initialize({
    FRAME: [
      { frameId: 1, objects: [saved(1)] },
      { frameId: 2, objects: [saved(2, 2, "MODEL")] },
      { frameId: 3, objects: [saved(3, 3, "MODEL")] },
    ],
  });
  expect(
    collectObjects(data.items(), data.baseline()).FRAME.flatMap(
      (frame) => frame.objects,
    ),
  ).toHaveLength(1);
  data.edit("3", { name: "model edited" });
  data.sync(sync(saved(3, 3, "MODEL"), saved(8, 8)));
  const frames = collectObjects(data.items(), data.baseline()).FRAME;
  expect(frames.find((frame) => frame.frameId === 1)?.objects).toEqual([]);
  expect(frames.find((frame) => frame.frameId === 2)?.objects[0]).toMatchObject(
    { reviewAction: "DELETE", originObjectId: 2, classAttributes: null },
  );
  expect(frames.find((frame) => frame.frameId === 3)?.objects[0]).toMatchObject(
    { reviewAction: "MODIFY", originObjectId: 3, name: "model edited" },
  );
  expect(
    frames.find((frame) => frame.frameId === 3)?.objects[0],
  ).not.toHaveProperty("id");
  expect(frames.find((frame) => frame.frameId === 8)?.objects[0]).toMatchObject(
    { reviewAction: "ADD", frontId: expect.any(String) },
  );
  expect(
    frames.find((frame) => frame.frameId === 8)?.objects[0],
  ).not.toHaveProperty("id");
});
it("one object can own multiple drawings; every child gets a display update and collects once", () => {
  const data = new AnnotationObjects();
  data.initialize({ FRAME: [{ frameId: 1, objects: [saved(1)] }] });
  const item = data.items()[0]!;
  const grouped: ObjectRecord = {
    ...item,
    annotations: [
      ...item.annotations,
      { ...item.annotations[0]!, id: "extra" },
    ],
  };
  expect(data.displayUpdates(grouped, "label")).toEqual([
    { annotationId: "1", name: "item 1", labelName: "label" },
    { annotationId: "extra", name: "item 1", labelName: "label" },
  ]);
  expect(
    collectObjects([grouped], data.baseline()).FRAME[0]?.objects,
  ).toHaveLength(1);
});
it("does not offer a merge when another frame in the source track is occupied by the target", () => {
  const data = new AnnotationObjects();
  const a = saved(1, 1),
    b = saved(2, 2),
    c = saved(3, 2),
    d = saved(4, 3);
  data.initialize({
    FRAME: [
      { frameId: 1, objects: [a] },
      { frameId: 2, objects: [b, c] },
      { frameId: 3, objects: [d] },
    ],
  });
  data.associate("2", "1");
  data.associate("4", "3");
  const first = data.items().find((item) => item.key === "1")!;
  expect(relationOptions(data.items(), first)).toHaveLength(1);
  // 唯一选项是自身 track 的另一帧代表，冲突的目标整条 track 不出现。
  expect(relationOptions(data.items(), first)[0]?.value).toBe("2");
  expect(data.associate("1", "3")).toBe(false);
});
it("submission checks configured properties even on objects outside the visible segment", () => {
  const data = new AnnotationObjects();
  data.initialize({
    FRAME: [
      { frameId: 1, objects: [saved(1)] },
      { frameId: 2, objects: [saved(2)] },
    ],
  });
  const records = data.items();
  const errors = validateObjects(
    records,
    [
      {
        labelId: 10,
        labelType: "NORMAL",
        labelName: "item",
        labelColor: null,
        toolBinding: null,
        attributes: [
          {
            attributeId: 7,
            attributeName: "required",
            attributeDescription: null,
            sortOrder: 0,
            config: { valueType: "TEXT", required: true },
          },
        ],
      },
    ],
    (key) => key,
  );
  expect(errors.map((error) => error.field)).toEqual(["1.7", "2.7"]);
  expect(() =>
    collectObjects([{ ...records[0]!, meta: { time: 0 } }], []),
  ).toThrow("missingFrame");
});
it("preserves initialized empty frames in the collected snapshot", () => {
  const data = new AnnotationObjects();
  data.initialize({
    FRAME: [
      { frameId: 1, objects: [] },
      { frameId: 2, objects: [saved(2)] },
    ],
  });
  expect(
    collectObjects(data.items(), data.baseline(), data.frameIds()).FRAME,
  ).toMatchObject([
    { frameId: 1, objects: [] },
    { frameId: 2, objects: [{ id: 2 }] },
  ]);
});
it("does not conceal missing frame metadata in the latest complete drawing snapshot", () => {
  const data = new AnnotationObjects();
  data.initialize({ FRAME: [{ frameId: 1, objects: [saved(1)] }] });
  data.sync({
    action: "sync",
    annotations: [
      {
        annotationId: "1",
        annotationName: "item 1",
        annotation: { ...saved(1), labelAttributes: { color: "red" } },
      },
    ],
  });
  expect(data.visible({ start: 0, end: 1 })).toEqual([]);
  expect(() =>
    collectObjects(data.items(), data.baseline(), data.frameIds()),
  ).toThrow("missingFrame");
});
