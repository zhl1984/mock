import { describe, expect, it } from "vitest";
import { decodeMedicalIntensity } from "@/api/medical-measurement";
import { measurementLabels, millimeters } from "./measurementLabels";
import { editDiameter, perpendicularAxes } from "./measurementBidirectional";
import { intensityStatistics, validMeasurement } from "./measurementGeometry";
import type { MedicalMeasurement } from "./types";

/** 已知HU两区影像，用于区分真实强度、JPEG灰度和小数均值。 */
function frame() {
  const values = new Int16Array(512 * 512);
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) values[y * 512 + x] = x < 256 ? -1000 : 935;
  return { width: 512, height: 512, values };
}
const box = [
  { x: 25, y: 25 },
  { x: 75, y: 75 },
];

describe("医疗测量参数与物理标定", () => {
  it("原始强度解码保留负值和超过255的值，拒绝损坏编码", () => {
    const data = new Uint8ClampedArray(512 * 512 * 4);
    for (let i = 0; i < 512 * 512; i++) {
      data[i * 4 + 1] = 128;
      data[i * 4 + 3] = 255;
    }
    data[0] = 0;
    data[1] = 124; // -1024 HU
    data[4] = 255;
    data[5] = 139; // 3071 HU
    const image = {
      width: 512,
      height: 512,
      data,
      colorSpace: "srgb",
    } as ImageData;
    expect([...decodeMedicalIntensity(image).values.slice(0, 2)]).toEqual([
      -1024, 3071,
    ]);
    data[2] = 1;
    expect(() => decodeMedicalIntensity(image)).toThrow(
      "Invalid medical intensity encoding",
    );
  });

  it("512像素按0.703125间距转换成360mm，长度和双径带一位小数", () => {
    expect(millimeters({ x: 0, y: 0 }, { x: 100, y: 0 })).toBe(360);
    expect(measurementLabels({ tool: "length", points: box })).toEqual([
      "254.6 mm",
    ]);
    expect(
      measurementLabels({
        tool: "bidirectional",
        points: perpendicularAxes({ x: 25, y: 50 }, { x: 75, y: 50 }),
      }),
    ).toEqual(["L: 180.0 mm", "W: 120.0 mm"]);
  });

  it("矩形参数使用精确面积、真实HU统计和参考图字段顺序", () => {
    const item: MedicalMeasurement = { tool: "rectangle", points: box };
    const stats = intensityStatistics(item, frame());
    expect(stats).toEqual({
      count: 256 * 256,
      mean: -32.5,
      min: -1000,
      max: 935,
      deviation: 967.5,
    });
    expect(measurementLabels(item, frame())).toEqual([
      "Area: 32400 mm²",
      "Mean: -32.5 HU",
      "Max: 935 HU",
      "Min: -1000 HU",
      "Std Dev: 968 HU",
    ]);
    expect(measurementLabels(item).slice(1)).toEqual([
      "Mean: — HU",
      "Max: — HU",
      "Min: — HU",
      "Std Dev: — HU",
    ]);
  });

  it("圆带Radius、手绘带Perimeter，样条与智能边缘只有Area", () => {
    const circle: MedicalMeasurement = {
      tool: "circle",
      points: [
        { x: 50, y: 50 },
        { x: 60, y: 50 },
      ],
    };
    expect(measurementLabels(circle, frame()).slice(0, 2)).toEqual([
      "Radius: 36.0 mm",
      "Area: 4072 mm²",
    ]);
    const points = [
      { x: 25, y: 25 },
      { x: 75, y: 25 },
      { x: 75, y: 75 },
      { x: 25, y: 75 },
    ];
    expect(
      measurementLabels({ tool: "freehand", points }, frame()).at(-1),
    ).toBe("Perimeter: 720.0 mm");
    for (const tool of ["spline", "livewire"] as const) {
      const labels = measurementLabels({ tool, points }, frame());
      expect(labels).toHaveLength(1);
      expect(labels[0]).toMatch(/^Area: \d+ mm²$/);
    }
  });
});

describe("双径调整约束", () => {
  it("四端点编辑始终垂直，短径交于长径中点且对端保持固定", () => {
    const original: MedicalMeasurement = {
      tool: "bidirectional",
      points: perpendicularAxes({ x: 20, y: 20 }, { x: 70, y: 60 }),
    };
    for (let handle = 0; handle < 4; handle++) {
      for (const point of [
        { x: 5, y: 95 },
        { x: 95, y: 5 },
        { x: 45, y: 45 },
      ]) {
        const changed = editDiameter(original, handle, point);
        const [a, b, c, d] = changed.points;
        expect(
          (b!.x - a!.x) * (d!.x - c!.x) + (b!.y - a!.y) * (d!.y - c!.y),
        ).toBeCloseTo(0);
        expect(
          (c!.x - (a!.x + b!.x) / 2) * (b!.x - a!.x) +
            (c!.y - (a!.y + b!.y) / 2) * (b!.y - a!.y),
        ).toBeCloseTo(0);
        if (handle >= 2) {
          const fixed = handle === 2 ? 3 : 2;
          expect(changed.points[fixed]).toEqual(original.points[fixed]);
          expect(changed.points.slice(0, 2)).toEqual(
            original.points.slice(0, 2),
          );
        }
        expect(validMeasurement(changed)).toBe(true);
      }
    }
    const flat = {
      ...original,
      points: perpendicularAxes({ x: 0, y: 0 }, { x: 0, y: 0 }),
    };
    expect(
      flat.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
    ).toBe(true);
    expect(validMeasurement(flat)).toBe(false);
    expect(original.points[0]).toEqual({ x: 20, y: 20 });
  });

  it("短径单端变长后，另一端固定；长径旋转保留不对称长度", () => {
    const item: MedicalMeasurement = {
      tool: "bidirectional",
      points: perpendicularAxes({ x: 20, y: 50 }, { x: 80, y: 50 }),
    };
    const upper = editDiameter(item, 2, { x: 55, y: 20 });
    expect(upper.points).toEqual([
      { x: 20, y: 50 },
      { x: 80, y: 50 },
      { x: 50, y: 20 },
      { x: 50, y: 70 },
    ]);
    const lower = editDiameter(upper, 3, { x: 60, y: 65 });
    expect(lower.points[2]).toEqual(upper.points[2]);
    expect(lower.points[3]).toEqual({ x: 50, y: 65 });
    const rotated = editDiameter(lower, 1, { x: 70, y: 80 });
    const [a, b, c, d] = rotated.points;
    const center = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
    expect(Math.hypot(c!.x - center.x, c!.y - center.y)).toBeCloseTo(30);
    expect(Math.hypot(d!.x - center.x, d!.y - center.y)).toBeCloseTo(15);
  });
});
