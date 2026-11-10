import { describe, expect, it } from "vitest";
import {
  decodeMask,
  encodeMask,
  floodMask,
  isMaskData,
  maskBounds,
  maskContains,
  maskDimensions,
  paintMask,
} from "./mask";

describe("Mask 像素几何", () => {
  it("最小笔刷在像素交点仍能画出并擦除，不产生空对象", () => {
    const pixels = new Uint8Array(100);
    paintMask(pixels, 10, 10, { x: 5, y: 5 }, { x: 5, y: 5 }, 0.5, 0.5, false);
    expect(pixels[55]).toBe(1);
    paintMask(pixels, 10, 10, { x: 5, y: 5 }, { x: 5, y: 5 }, 0.5, 0.5, true);
    expect(pixels.some(Boolean)).toBe(false);
  });

  it("保持图像比例并限制最长边，游程序列化保留不相连像素和空洞", () => {
    expect(maskDimensions(3200, 1800)).toEqual({ width: 1600, height: 900 });
    const pixels = Uint8Array.from([1, 1, 0, 1, 0, 0, 0, 1]);
    const mask = encodeMask(pixels, 4, 2);
    expect(mask.runs).toEqual([0, 2, 3, 1, 7, 1]);
    expect(decodeMask(mask)).toEqual(pixels);
    expect(maskContains(mask, { x: 60, y: 10 })).toBe(false);
    expect(maskContains(mask, { x: 90, y: 10 })).toBe(true);
    expect(maskContains(mask, { x: 100, y: 10 })).toBe(false);
    expect(maskBounds(mask)).toEqual({ x: 0, y: 0, width: 100, height: 100 });
  });

  it("窄小对象、跨行游程及擦空对象有准确边界", () => {
    expect(maskBounds({ width: 10, height: 10, runs: [42, 2] })).toEqual({
      x: 20,
      y: 40,
      width: 20,
      height: 10,
    });
    expect(maskBounds({ width: 10, height: 10, runs: [49, 2] })).toEqual({
      x: 0,
      y: 40,
      width: 100,
      height: 20,
    });
    expect(maskBounds({ width: 10, height: 10, runs: [] })).toBeUndefined();
  });

  it("拒绝越界、重叠、缺项和非整数游程，兼容空草稿", () => {
    expect(isMaskData({ width: 10, height: 10, runs: [0, 100] })).toBe(true);
    for (const runs of [
      [0],
      [-1, 2],
      [99, 2],
      [0, 0],
      [0, 3, 2, 1],
      [0, 1.5],
    ]) {
      expect(isMaskData({ width: 10, height: 10, runs })).toBe(false);
    }
    expect(isMaskData({ width: 20000, height: 10, runs: [] })).toBe(false);
  });

  it("稀疏指针移动仍画连续轨迹，擦除不影响原始像素快照并裁切边缘", () => {
    const pixels = new Uint8Array(10000);
    paintMask(
      pixels,
      100,
      100,
      { x: -5, y: 50 },
      { x: 105, y: 50 },
      4,
      4,
      false,
    );
    for (let x = 0; x < 100; x++) expect(pixels[50 * 100 + x]).toBe(1);
    expect(pixels[0]).toBe(0);
    const original = encodeMask(pixels, 100, 100);
    paintMask(pixels, 100, 100, { x: 50, y: 50 }, { x: 50, y: 50 }, 8, 8, true);
    expect(pixels[5050]).toBe(0);
    expect(maskContains(original, { x: 50, y: 50 })).toBe(true);
  });

  it("魔棒只选种子容差内的四邻域，不跨行或跨同色孤岛", () => {
    const colors = [20, 25, 200, 20, 200, 200, 20, 200, 20];
    const image = Uint8ClampedArray.from(
      colors.flatMap((color) => [color, color, color, 255]),
    );
    const pixels = new Uint8Array(9);
    floodMask(pixels, 3, 3, image, { x: 0, y: 0 }, 6);
    expect([...pixels]).toEqual([1, 1, 0, 1, 0, 0, 1, 0, 0]);
    const strict = new Uint8Array(9);
    floodMask(strict, 3, 3, image, { x: 0, y: 0 }, 0);
    expect(strict[1]).toBe(0);
  });
});
