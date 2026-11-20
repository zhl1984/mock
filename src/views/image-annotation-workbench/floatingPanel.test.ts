import { describe, expect, it } from "vitest";
import {
  constrainPanelBounds,
  resizePanelBounds,
  type PanelResizeEdge,
} from "./floatingPanel";

describe("悬窗边角缩放", () => {
  const bounds = { x: 100, y: 100, width: 320, height: 400 };
  const area = { width: 800, height: 600 };
  it("八个方向都只移动对应边，对边保持不变", () => {
    const expected = {
      n: { x: 100, y: 120, width: 320, height: 380 },
      s: { x: 100, y: 100, width: 320, height: 420 },
      e: { x: 100, y: 100, width: 340, height: 400 },
      w: { x: 120, y: 100, width: 300, height: 400 },
      ne: { x: 100, y: 120, width: 340, height: 380 },
      nw: { x: 120, y: 120, width: 300, height: 380 },
      se: { x: 100, y: 100, width: 340, height: 420 },
      sw: { x: 120, y: 100, width: 300, height: 420 },
    };
    for (const edge of Object.keys(expected) as PanelResizeEdge[]) {
      expect(resizePanelBounds(bounds, edge, 20, 20, area)).toEqual(
        expected[edge],
      );
    }
  });
  it("最小200×200px，最大不越过画布，并在宿主变小时校正位置", () => {
    expect(resizePanelBounds(bounds, "nw", 1000, 1000, area)).toEqual({
      x: 220,
      y: 300,
      width: 200,
      height: 200,
    });
    expect(resizePanelBounds(bounds, "se", -1000, -1000, area)).toEqual({
      x: 100,
      y: 100,
      width: 200,
      height: 200,
    });
    expect(resizePanelBounds(bounds, "nw", -1000, -1000, area)).toEqual({
      x: 0,
      y: 0,
      width: 420,
      height: 500,
    });
    expect(resizePanelBounds(bounds, "se", 1000, 1000, area)).toEqual({
      x: 100,
      y: 100,
      width: 700,
      height: 500,
    });
    expect(constrainPanelBounds(bounds, { width: 250, height: 300 })).toEqual({
      x: 0,
      y: 0,
      width: 250,
      height: 300,
    });
  });
});
