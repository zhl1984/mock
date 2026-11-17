import { describe, expect, it } from "vitest";
import { cuboidFaces, cuboidVertices, rectangleCorners } from "./cuboid";
import { positionPastedResult } from "./useAnnotationPaste";
import { annotationCenter, interpolateTrack } from "./sequence";
import type { ImageAnnotationResult } from "./types";

const first = rectangleCorners({ x: 10, y: 10, width: 20, height: 30 });
const second = rectangleCorners({ x: 50, y: 20, width: 30, height: 60 });
const result: ImageAnnotationResult = {
  id: "cube",
  label: "小轿车",
  order: 1,
  x: 10,
  y: 10,
  width: 70,
  height: 70,
  shape: "cuboid",
  points: [...first, ...second],
  visible: true,
  isAiSuggestion: false,
};

describe("双矩形立体框", () => {
  it("八点保留独立面尺寸，连线按同一角点顺序匹配，轨迹中心使用两面整体范围", () => {
    const faces = cuboidFaces(result);
    expect(faces.front).toBe("10,10 30,10 30,40 10,40");
    expect(faces.back).toBe("50,20 80,20 80,80 50,80");
    expect(faces.sides).toEqual([
      "10,10 30,10 80,20 50,20",
      "30,10 30,40 80,80 80,20",
      "30,40 10,40 50,80 80,80",
      "10,40 10,10 50,20 50,80",
    ]);
    expect(faces.edges).toEqual(
      first.map((p, i) => ({
        x1: p.x,
        y1: p.y,
        x2: second[i].x,
        y2: second[i].y,
      })),
    );
    expect(annotationCenter(result)).toEqual({ x: 45, y: 45 });
  });
  it("旧四点和偏移数据仍能还原第二面，且不改写原始数据", () => {
    const legacy = { ...result, points: first, depthOffset: { x: 10, y: 20 } };
    const vertices = cuboidVertices(legacy);
    expect(vertices).toEqual([
      ...first,
      ...first.map((p) => ({ x: p.x + 10, y: p.y + 20 })),
    ]);
    expect(legacy.points).toEqual(first);
    expect(cuboidFaces(legacy).edges).toHaveLength(4);
  });
  it("复制到图片边缘时八点整体平移，不裁切或改变两面比例", () => {
    const pasted = positionPastedResult(result, { x: 100, y: 100 })!;
    expect(pasted).toMatchObject({ x: 30, y: 30, width: 70, height: 70 });
    expect(pasted.points).toEqual(
      result.points!.map((p) => ({ x: p.x + 20, y: p.y + 20 })),
    );
    expect(result.points).toEqual([...first, ...second]);
  });
  it("两关键帧的八点分别插值，保留第二面的独立尺寸", () => {
    const right = {
      ...result,
      points: [
        ...rectangleCorners({ x: 20, y: 20, width: 20, height: 30 }),
        ...rectangleCorners({ x: 40, y: 30, width: 50, height: 60 }),
      ],
    };
    const track = interpolateTrack({
      id: result.id,
      keyframes: { 1: result, 3: right },
      interpolated: {},
    });
    expect(track.interpolated[2].points).toEqual(
      result.points!.map((p, i) => ({
        x: (p.x + right.points[i].x) / 2,
        y: (p.y + right.points[i].y) / 2,
      })),
    );
    expect(cuboidFaces(track.interpolated[2]).edges).toHaveLength(4);
  });
});
