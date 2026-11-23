import { expect, it } from "vitest";
import { readFrameAnnotations, updateSceneAnnotation } from "./annotationData";

/** 真实初始化分组用于防止把 frame 误当成旧 annotation 包装。 */
const object = {
  id: 42,
  name: "商品 1",
  labelId: 379,
  labelAttributes: { color: "red" },
  classAttributes: {
    modelObject: null,
    frontObject: { time: 0, frameIndex: 0, geometry: { points: [] } },
  },
};

it("expands FRAME groups and retains complete scene objects", () => {
  const parsed = readFrameAnnotations([{ frameId: 136674, objects: [object] }]);
  expect(parsed).toEqual([
    {
      item: {
        id: "42",
        name: "商品 1",
        labelId: 379,
        frameId: 136674,
        time: 0,
      },
      drawing: object,
    },
  ]);
  expect(readFrameAnnotations([])).toEqual([]);
  expect(readFrameAnnotations([{ frameId: 1, objects: [null] }])).toBeNull();
  expect(
    readFrameAnnotations([{ annotationId: "42", annotation: object }]),
  ).toBeNull();
});

it("uses object frameId and edits direct objects without losing geometry", () => {
  const parsed = readFrameAnnotations([
    { frameId: 1, objects: [{ ...object, frameId: 2 }] },
  ]);
  expect(parsed?.[0]?.item.frameId).toBe(2);
  const item = { id: "42", name: "修改后", labelId: 379, frameId: 3, time: 2 };
  const result = updateSceneAnnotation(item, {
    ...object,
    labelAttributes: { color: "red", _meta: { time: 99 } },
  });
  expect(result).toMatchObject({
    id: 42,
    name: "修改后",
    frameId: 3,
    labelAttributes: { color: "red" },
    classAttributes: {
      frontObject: { time: 2, frameIndex: 0, geometry: { points: [] } },
    },
  });
  expect(result.labelAttributes).not.toHaveProperty("_meta");
  expect(object.classAttributes.frontObject.time).toBe(0);
  expect(updateSceneAnnotation(item).id).toBe("42");
});
