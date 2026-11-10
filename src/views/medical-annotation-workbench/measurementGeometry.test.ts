import { describe, expect, it } from "vitest";
import {
  area,
  distance,
  grayStatistics,
  measurementPath,
  outline,
  translateMeasurement,
  validMeasurement,
} from "./measurementGeometry";
import { createEdgeTracer } from "./measurementEdges";
import type { MedicalMeasurement } from "./types";

/** 构造可预测灰度，验证统计来自轮廓内实际像素而非演示常数。 */
function grayImage(): ImageData {
  const data = new Uint8ClampedArray(512 * 512 * 4);
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      const offset = (y * 512 + x) * 4;
      data.fill(x < 256 ? 40 : 200, offset, offset + 3);
      data[offset + 3] = 255;
    }
  return { width: 512, height: 512, data, colorSpace: "srgb" };
}

describe("医疗测量几何与影像计算", () => {
  it("文字位置有限且兼容旧记录，整体平移跟随文字而端点编辑可独立保留", () => {
    const item: MedicalMeasurement = {
      tool: "length",
      points: [
        { x: 10, y: 10 },
        { x: 30, y: 20 },
      ],
    };
    expect(validMeasurement(item)).toBe(true);
    for (const position of [
      { x: NaN, y: 40 },
      { x: 40, y: Infinity },
      { x: -1, y: 10 },
      { x: 10, y: 101 },
      null,
    ]) {
      expect(validMeasurement({ ...item, labelPosition: position })).toBe(
        false,
      );
    }
    const moved = translateMeasurement(
      { ...item, labelPosition: { x: 50, y: 40 } },
      { x: 10, y: 5 },
    );
    expect(moved.labelPosition).toEqual({ x: 60, y: 45 });
    expect(moved.points).toEqual([
      { x: 20, y: 15 },
      { x: 40, y: 25 },
    ]);
  });
  it("长度和面积基于影像像素，水平及竖直线仍有效", () => {
    expect(distance({ x: 0, y: 0 }, { x: 100, y: 0 })).toBe(512);
    const rectangle: MedicalMeasurement = {
      tool: "rectangle",
      points: [
        { x: 10, y: 10 },
        { x: 20, y: 30 },
      ],
    };
    expect(area(outline(rectangle))).toBeCloseTo(51.2 * 102.4);
    for (const end of [
      { x: 20, y: 10 },
      { x: 10, y: 20 },
    ]) {
      expect(
        validMeasurement({ tool: "length", points: [{ x: 10, y: 10 }, end] }),
      ).toBe(true);
    }
  });

  it("拒绝退化、越界、未知工具、缺字注释及不完整双向测量", () => {
    const points = [
      { x: 10, y: 10 },
      { x: 20, y: 10 },
    ];
    for (const value of [
      null,
      { tool: "unknown", points },
      { tool: "rectangle", points },
      { tool: "annotation", points, text: " " },
      { tool: "bidirectional", points },
      { tool: "length", points: [{ x: -1, y: 0 }, points[1]] },
      {
        tool: "circle",
        points: [
          { x: 1, y: 1 },
          { x: 80, y: 80 },
        ],
      },
    ]) {
      expect(validMeasurement(value)).toBe(false);
    }
    expect(
      validMeasurement({ tool: "annotation", points, text: "复查区域" }),
    ).toBe(true);
  });

  it("双向测量两轴独立，样条为通过控制点的平滑闭合轮廓", () => {
    const cross: MedicalMeasurement = {
      tool: "bidirectional",
      points: [
        { x: 10, y: 20 },
        { x: 30, y: 20 },
        { x: 20, y: 10 },
        { x: 20, y: 30 },
      ],
    };
    expect(validMeasurement(cross)).toBe(true);
    expect(measurementPath(cross).match(/M/g)).toHaveLength(2);
    const spline: MedicalMeasurement = {
      tool: "spline",
      points: [
        { x: 20, y: 20 },
        { x: 40, y: 20 },
        { x: 30, y: 40 },
      ],
    };
    expect(outline(spline)).toHaveLength(36);
    expect(outline(spline)).toContainEqual(spline.points[1]);
    expect(measurementPath(spline)).toMatch(/ Z$/);
  });

  it("圆按完整轮廓约束平移，保留半径与原始数据", () => {
    const circle: MedicalMeasurement = {
      tool: "circle",
      points: [
        { x: 50, y: 50 },
        { x: 60, y: 50 },
      ],
    };
    const moved = translateMeasurement(circle, { x: 100, y: -100 });
    expect(moved.points[0]).toEqual({ x: 90, y: 10 });
    expect(distance(moved.points[0]!, moved.points[1]!)).toBeCloseTo(51.2);
    expect(validMeasurement(moved)).toBe(true);
    expect(circle.points[0]).toEqual({ x: 50, y: 50 });
  });

  it("ROI仅统计封闭区域中的灰度，包含均值、极值和标准差", () => {
    const image = grayImage();
    const left: MedicalMeasurement = {
      tool: "rectangle",
      points: [
        { x: 0, y: 0 },
        { x: 25, y: 25 },
      ],
    };
    expect(grayStatistics(left, image)).toEqual({
      mean: 40,
      min: 40,
      max: 40,
      deviation: 0,
      count: 128 * 128,
    });
    const both = {
      ...left,
      points: [
        { x: 25, y: 25 },
        { x: 75, y: 75 },
      ],
    };
    expect(grayStatistics(both, image)).toEqual({
      mean: 120,
      min: 40,
      max: 200,
      deviation: 80,
      count: 256 * 256,
    });
    expect(grayStatistics({ ...left, tool: "length" }, image)).toBeUndefined();
  });

  it("智能边缘沿实际梯度寻路，结果保持端点且可重新锚定", () => {
    const tracer = createEdgeTracer(grayImage());
    tracer.anchor({ x: 50, y: 20 });
    const end = { x: 50, y: 80 };
    const path = tracer.path(end);
    expect(path.at(-1)).toEqual(end);
    expect(path.length).toBeGreaterThan(50);
    expect(path.every((p) => p.x >= 48 && p.x <= 52)).toBe(true);
    tracer.anchor(end);
    expect(tracer.path({ x: 50, y: 20 }).at(-1)).toEqual({ x: 50, y: 20 });
  });
});
