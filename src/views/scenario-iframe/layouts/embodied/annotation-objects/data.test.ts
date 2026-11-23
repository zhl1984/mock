import { expect, it, vi } from "vitest";
import { AnnotationObjects } from "./data";
import { relationOptions, selectedRelation } from "./relations";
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
    labelAttributes: { color: "red" },
    frameId,
    classAttributes: {
      frontObject: { opaque: [id, 2], frameIndex: frameId, time: frameId / 10 },
    },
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
  moved.classAttributes.frontObject.time = 9;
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
  const label = {
    labelId: 10,
    labelName: "label",
    labelType: "NORMAL" as const,
    labelColor: "#1677ff",
    toolBinding: null,
    attributes: [],
  };
  const update = data.displayUpdate(grouped, label);
  expect(update).toMatchObject({ annotationId: "1", action: "update" });
  expect(update?.annotation).toMatchObject({
    id: 1,
    name: "item 1",
    labelId: 10,
    labelAttributes: { color: "red" },
    classAttributes: {
      frontObject: { color: "#1677ff", frameIndex: 1, opaque: [1, 2] },
    },
  });
  expect(update?.annotation).not.toHaveProperty("annotationId");
  expect(update?.annotation).not.toHaveProperty("config");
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
  // 自身后续成员不能作为根候选，另一实体因同帧冲突也不可选。
  expect(relationOptions(data.items(), first)).toEqual([]);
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
        annotation: { ...saved(1), frameId: undefined, classAttributes: null },
      },
    ],
  });
  expect(data.visible({ start: 0, end: 1 })).toEqual([]);
  expect(() =>
    collectObjects(data.items(), data.baseline(), data.frameIds()),
  ).toThrow("missingFrame");
});

it("accepts direct scene objects without metadata in attributes", () => {
  const data = new AnnotationObjects();
  data.initialize(null);
  const object = {
    ...saved(8, 12),
    labelAttributes: { color: "red", _meta: { time: 999, frameId: 999 } },
  };
  expect(data.sync({ action: "add", annotation: object })).toBe(true);
  expect(data.items()[0]?.meta).toEqual({
    frameId: 12,
    frameIndex: 12,
    time: 1.2,
  });
  const result = collectObjects(data.items(), data.baseline());
  expect(result.FRAME[0]?.objects[0]?.labelAttributes).toEqual({
    color: "red",
  });
  expect(result.FRAME[0]?.objects[0]?.classAttributes).toEqual(
    object.classAttributes,
  );
  data.edit("8", { values: { color: "blue" } });
  expect(
    data.sync({
      action: "update",
      annotation: {
        ...object,
        frameId: 13,
        labelAttributes: {
          color: "red",
          _meta: { frameIndex: 999, time: 999 },
        },
        classAttributes: {
          frontObject: { time: 0, geometry: { points: [] }, frameIndex: 0 },
        },
      },
    }),
  ).toBe(true);
  expect(data.items()[0]?.meta).toEqual({
    frameId: 13,
    frameIndex: 0,
    time: 0,
  });
  const updated = collectObjects(data.items(), data.baseline());
  expect(updated.FRAME[0]?.objects[0]?.labelAttributes).toEqual({
    color: "blue",
  });
  expect(updated.FRAME[0]?.objects[0]?.classAttributes).toEqual({
    frontObject: { time: 0, geometry: { points: [] }, frameIndex: 0 },
  });
  expect(data.sync({ action: "delete", annotation: { id: 8 } })).toBe(true);
  expect(data.items()).toEqual([]);
});

it("keeps relations one-way, offers only roots and redirects all descendants", () => {
  const data = new AnnotationObjects();
  data.initialize({
    FRAME: [1, 2, 3, 4].map((id) => ({
      frameId: id,
      objects: [saved(id, id === 4 ? 0 : id)],
    })),
  });
  data.edit("1", { values: { detail: { value: "root" } } });
  data.edit("2", { name: "child" });
  expect(data.associate("2", "1")).toBe(true);
  let items = data.items();
  expect(selectedRelation(items, items[0]!)).toBeUndefined();
  expect(selectedRelation(items, items[1]!)).toBe("1");
  expect(relationOptions(items, items[2]!).map((item) => item.value)).toEqual([
    "4",
    "1",
  ]);
  expect(data.associate("3", "2")).toBe(false);
  expect(data.associate("3", "1")).toBe(true);
  data.edit("2", { values: { detail: { value: "independent" } } });
  expect(data.associate("1", "4")).toBe(true);
  items = data.items();
  expect(
    items.slice(0, 3).map((item) => selectedRelation(items, item)),
  ).toEqual(["4", "4", "4"]);
  expect(selectedRelation(items, items[3]!)).toBeUndefined();
  expect(items[1]).toMatchObject({
    name: "child",
    meta: { frameIndex: 2, time: 0.2 },
    values: { detail: { value: "independent" } },
  });
  expect(items[2]?.values).toEqual({ detail: { value: "root" } });
  expect(data.associate("4", "1")).toBe(false);
  expect(data.associate("2", null)).toBe(true);
  items = data.items();
  expect(selectedRelation(items, items[1]!)).toBeUndefined();
  expect(selectedRelation(items, items[2]!)).toBe("4");
  expect(items[1]?.values).toEqual({ detail: { value: "independent" } });
  expect(data.associate("2", "1")).toBe(false);
  expect(data.associate("2", "4")).toBe(true);
  data.edit("2", { values: { color: "local" } });
  expect(data.associate("2", "4")).toBe(true);
  expect(data.items()[1]?.values).toEqual({ color: "local" });
});

it("persists the chosen earlier root independently of input order", () => {
  const data = new AnnotationObjects();
  data.initialize({
    FRAME: [1, 2, 3].map((id) => ({
      frameId: id,
      objects: [saved(id, id === 3 ? 0 : id)],
    })),
  });
  expect(data.associate("1", "3")).toBe(true);
  expect(data.associate("2", "3")).toBe(true);
  const payload = collectObjects(data.items(), data.baseline());
  const restored = new AnnotationObjects();
  expect(restored.initialize(payload)).toBe(true);
  const items = restored.items();
  expect(items.map((item) => selectedRelation(items, item))).toEqual([
    "3",
    "3",
    undefined,
  ]);
  expect(payload.FRAME[0]?.objects[0]?.labelAttributes).not.toHaveProperty(
    "relationRootId",
  );
  // 后端保存后分配新主键，仍从共享轨迹中的明确根恢复方向。
  const remapped = {
    FRAME: payload.FRAME.map((frame) => ({
      ...frame,
      objects: frame.objects.map((object) => ({
        ...object,
        id: Number(object.id) + 100,
      })),
    })),
  };
  expect(restored.initialize(remapped)).toBe(true);
  const remappedItems = restored.items();
  expect(
    remappedItems.map((item) => selectedRelation(remappedItems, item)),
  ).toEqual(["103", "103", undefined]);
});

it("flattens long root redirects and moves a single member without its siblings", () => {
  const data = new AnnotationObjects();
  data.initialize({
    FRAME: Array.from({ length: 15 }, (_, index) => ({
      frameId: index + 1,
      objects: [saved(index + 1, 15 - index)],
    })),
  });
  for (let id = 1; id < 14; id++)
    expect(data.associate(String(id), String(id + 1))).toBe(true);
  let items = data.items();
  expect(
    items.slice(0, 13).every((item) => selectedRelation(items, item) === "14"),
  ).toBe(true);
  expect(data.associate("2", "15")).toBe(true);
  items = data.items();
  expect(selectedRelation(items, items[1]!)).toBe("15");
  expect(selectedRelation(items, items[0]!)).toBe("14");
  expect(selectedRelation(items, items[13]!)).toBeUndefined();
});

it("reuses relation candidates for form edits and geometry echoes, but refreshes structural changes", () => {
  const data = new AnnotationObjects();
  data.initialize({
    FRAME: [1, 2, 3].map((id) => ({ frameId: id, objects: [saved(id)] })),
  });
  const index = data.relations();
  const range = { start: 0.1, end: 0.2 };
  const candidates = index.forRange(range);
  expect(candidates.get("1")?.options).toEqual([]);
  expect(candidates.has("3")).toBe(false);
  data.edit("1", { name: "renamed", values: { color: "blue" } });
  const moved = saved(1);
  moved.classAttributes.frontObject.opaque = [999];
  data.sync({ action: "update", annotation: moved });
  expect(data.relations()).toBe(index);
  data.sync(sync(moved, saved(2), saved(3)));
  expect(data.relations()).toBe(index);
  expect(data.relations().forRange({ ...range })).toBe(candidates);
  expect(data.associate("2", "1")).toBe(true);
  const related = data.relations();
  expect(data.items()[1]?.values).toEqual({ color: "blue" });
  expect(related).not.toBe(index);
  expect(related.forRange(range).get("2")).toEqual({
    selected: "1",
    options: ["1"],
  });
  expect(data.associate("2", "1")).toBe(true);
  expect(data.relations()).toBe(related);
  data.sync({ action: "add", annotation: saved(4) });
  const added = data.relations();
  expect(added).not.toBe(related);
  data.sync({ action: "delete", annotation: { id: 4 } });
  expect(data.relations()).not.toBe(added);
  const beforeLabel = data.relations();
  data.selectLabel("3", 20);
  expect(data.relations()).not.toBe(beforeLabel);
  expect(data.relations().forRange(range).get("2")?.options).toEqual(["1"]);
});

it("combines same-label roots across segments and refreshes frame conflicts and range membership", () => {
  const data = new AnnotationObjects();
  const fourth = saved(4, 2);
  data.initialize({
    FRAME: [1, 2, 3].map((id) => ({
      frameId: id,
      objects: [saved(id), ...(id === 2 ? [fourth] : [])],
    })),
  });
  data.associate("2", "1");
  const index = data.relations();
  const firstRange = { start: 0.1, end: 0.1 };
  expect(index.forRange(firstRange).get("1")?.options).toEqual([]);
  expect(index.forRange({ start: 0.3, end: 0.3 }).get("3")?.options).toEqual([
    "1",
    "4",
  ]);
  expect(index.forRange(null).size).toBe(0);
  const changed = saved(3, 2);
  changed.classAttributes.frontObject.time = 0.1;
  data.sync({ action: "update", annotation: changed });
  expect(data.relations()).not.toBe(index);
  expect(data.relations().forRange(firstRange).has("3")).toBe(true);
  expect(data.relations().forRange(firstRange).get("1")?.options).toEqual([]);
  data.reset();
  expect(data.relations().forRange(firstRange).size).toBe(0);
});

it("resolves thousands of stored links without recursion and reuses the resolved root", () => {
  const data = new AnnotationObjects();
  const count = 5000;
  data.initialize({
    FRAME: Array.from({ length: count }, (_, index) => {
      const id = index + 1;
      const object = saved(id);
      return {
        frameId: id,
        objects: [
          {
            ...object,
            trackId: "long-chain",
            classAttributes: {
              frontObject: {
                ...object.classAttributes.frontObject,
                relationRootId: id === count ? null : String(id + 1),
              },
            },
          },
        ],
      };
    }),
  });
  const relations = data.relations();
  for (let id = 1; id <= count; id++)
    expect(relations.rootKey(String(id))).toBe(String(count));
  expect(relations.forRange({ start: 0.1, end: 0.1 }).get("1")).toEqual({
    selected: String(count),
    options: [],
  });
});

it("offers only earlier sparse-frame roots in frame order without changing stored relations", () => {
  const data = new AnnotationObjects();
  const objects = [
    saved(6, 600),
    saved(3, 30),
    saved(1, 1),
    saved(4, 30),
    saved(2, 15),
  ];
  objects.forEach((object) => {
    object.classAttributes.frontObject.time =
      object.id === 6 || object.id === 3 ? 1 : 0;
  });
  data.initialize({ FRAME: [{ frameId: 1, objects }] });
  const before = data.items();
  const candidates = data.relations().forRange({ start: 1, end: 1 });
  expect([...candidates.keys()]).toEqual(["3", "6"]);
  expect(candidates.get("3")?.options).toEqual(["1", "2"]);
  expect(candidates.get("6")?.options).toEqual(["1", "2", "3", "4"]);
  expect(data.items()).toEqual(before);
  expect(data.associate("1", "6")).toBe(false);
  expect(data.associate("4", "3")).toBe(false);
  expect(data.associate("3", "2")).toBe(true);
  expect(
    data.relations().forRange({ start: 1, end: 1 }).get("6")?.options,
  ).toEqual(["1", "2", "4"]);
  data.sync({ action: "delete", annotation: { id: 4 } });
  expect(
    data.relations().forRange({ start: 1, end: 1 }).get("6")?.options,
  ).toEqual(["1", "2"]);
});
