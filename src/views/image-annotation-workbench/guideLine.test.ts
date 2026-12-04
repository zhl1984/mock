import { expect, it } from "vitest";
import { guideLinePath, sampleGuideLine } from "./guideLine";

it("使用单段三次贝塞尔曲线连接两条中心线，绘制和采样共用同一线形", () => {
  const points = [
    { x: 10, y: 20 },
    { x: 40, y: 20 },
    { x: 60, y: 80 },
    { x: 90, y: 80 },
  ];
  expect(guideLinePath(points)).toBe("M 10,20 C 40,20 60,80 90,80");

  const samples = sampleGuideLine(points);
  expect(samples[0]).toEqual(points[0]);
  expect(samples[32]).toEqual({ x: 30.9375, y: 29.375 });
  expect(samples[64]).toEqual({ x: 50, y: 50 });
  expect(samples.at(-1)).toEqual(points[3]);
});
