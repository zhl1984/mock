import { describe, expect, it } from "vitest";
import type { LlmMappedObject } from "@/api/llm-image-project/types";
import { toCanvasResults, fromCanvasResults } from "./llmGeometry";

const rectangle: LlmMappedObject = {
  id: "object-1",
  label: "car",
  mappedLabel: "小轿车",
  geometry: "rectangle",
  bbox: [100, 50, 400, 250],
  score: null,
  attributes: { custom: { value: 7 } },
};

describe("LLM canvas geometry", () => {
  it("未编辑的分数像素往返不产生浮点修订", () => {
    const object = {
      ...rectangle,
      bbox: [10.12345, 1.555, 81.23, 77.888] as LlmMappedObject["bbox"],
    };
    const canvas = toCanvasResults([object], 333, 997);
    expect(fromCanvasResults(canvas, [object], 333, 997)[0]?.bbox).toEqual(
      object.bbox,
    );
  });
  it("将原图像素转为百分比，保留模型类别并在往返后保留属性", () => {
    const results = toCanvasResults([rectangle], 1000, 500);
    expect(results[0]).toMatchObject({
      id: "object-1",
      label: "car",
      x: 10,
      y: 10,
      width: 30,
      height: 40,
    });
    const edited = { ...results[0]!, x: 20, width: 40, label: "barrier" };
    expect(
      fromCanvasResults([edited], [rectangle], 1000, 500)[0],
    ).toMatchObject({
      label: "barrier",
      bbox: [200, 50, 600, 250],
      attributes: rectangle.attributes,
    });
    expect(rectangle.bbox).toEqual([100, 50, 400, 250]);
  });

  it.each(["point", "polygon", "skeleton"] as const)(
    "%s 的顶点在非正方形图像中往返仍为原图像素",
    (geometry) => {
      const points =
        geometry === "point"
          ? [{ x: 120, y: 80 }]
          : [
              { x: 120, y: 80 },
              { x: 240, y: 160 },
              { x: 120, y: 160 },
            ];
      const object: LlmMappedObject = {
        ...rectangle,
        geometry,
        points,
        bbox: geometry === "point" ? [120, 80, 120, 80] : [120, 80, 240, 160],
      };
      const canvas = toCanvasResults([object], 1200, 800);
      expect(canvas[0]?.points?.[0]).toEqual({ x: 10, y: 10 });
      expect(fromCanvasResults(canvas, [object], 1200, 800)[0]).toMatchObject({
        points,
        bbox: object.bbox,
      });
    },
  );

  it("删除只移除对应目标，新增目标使用当前画布几何", () => {
    const second = { ...rectangle, id: "object-2" };
    const canvas = toCanvasResults([rectangle, second], 1000, 500);
    const next = fromCanvasResults(
      [canvas[1]!, { ...canvas[0]!, id: "new-target", label: "barrier" }],
      [rectangle, second],
      1000,
      500,
    );
    expect(next.map((object) => object.id)).toEqual(["object-2", "new-target"]);
    expect(next[1]).toMatchObject({
      label: "barrier",
      bbox: rectangle.bbox,
      attributes: {},
    });
  });
});
