import { describe, expect, it } from "vitest";
import {
  createSkeletonPreset,
  SKELETON_PRESET_NAMES,
} from "./skeleton-presets";
import { isSkeletonConfig } from "./skeleton-model";

const names = [
  "LSP 13 点",
  "LSP 14 点",
  "MPII 16 点",
  "COCO 17 点",
  "OpenPose 25 点",
];

describe("Excel骨骼预设", () => {
  it("下拉选项严格使用工作表名称及顺序，不接受不存在的预设", () => {
    expect(SKELETON_PRESET_NAMES).toEqual(names);
    expect(createSkeletonPreset("不存在", "#1677ff")).toBeUndefined();
  });
  it.each(names)(
    "%s 只加载工作表中的中文点名和数量，坐标及连线有效",
    (name) => {
      const config = createSkeletonPreset(name, "#1256ab")!;
      expect(config.points).toHaveLength(Number(name.match(/\d+/)![0]));
      expect(
        config.points.every((point) => /^[\u4e00-\u9fff]+$/.test(point.name)),
      ).toBe(true);
      expect(new Set(config.points.map((point) => point.name)).size).toBe(
        config.points.length,
      );
      expect(config.points.every((point) => point.color === "#1256ab")).toBe(
        true,
      );
      expect(config.edges.every((edge) => edge.color === "#000000")).toBe(true);
      expect(isSkeletonConfig(config)).toBe(true);
      const connected = new Set(
        config.edges.flatMap((edge) => [edge.startId, edge.endId]),
      );
      expect(connected.size).toBe(config.points.length);
    },
  );
  it("保留各表的中文名称差异及编号顺序", () => {
    const lsp13 = createSkeletonPreset("LSP 13 点", "#1677ff")!;
    expect(lsp13.points.map((point) => point.name)).toEqual([
      "右踝",
      "右膝",
      "右髋",
      "左髋",
      "左膝",
      "左踝",
      "右腕",
      "右肘",
      "右肩",
      "左肩",
      "左肘",
      "左腕",
      "头颈",
    ]);
    expect(
      createSkeletonPreset("LSP 14 点", "#1677ff")!
        .points.slice(-2)
        .map((point) => point.name),
    ).toEqual(["颈", "头顶"]);
    expect(
      createSkeletonPreset("MPII 16 点", "#1677ff")!
        .points.slice(6, 10)
        .map((point) => point.name),
    ).toEqual(["骨盆中心", "胸腔中心", "上颈", "头顶"]);
    expect(
      createSkeletonPreset("COCO 17 点", "#1677ff")!
        .points.slice(0, 5)
        .map((point) => point.name),
    ).toEqual(["鼻", "左眼", "右眼", "左耳", "右耳"]);
    expect(
      createSkeletonPreset("OpenPose 25 点", "#1677ff")!
        .points.slice(-6)
        .map((point) => point.name),
    ).toEqual([
      "左大脚趾",
      "左小脚趾",
      "左脚跟",
      "右大脚趾",
      "右小脚趾",
      "右脚跟",
    ]);
  });
  it("重新加载和不同标签获得独立ID及配置，颜色不会相互污染", () => {
    const first = createSkeletonPreset("COCO 17 点", "#1677ff")!;
    const next = createSkeletonPreset("COCO 17 点", "#ff6600")!;
    const ids = new Set(first.points.map((point) => point.id));
    expect(next.points.every((point) => !ids.has(point.id))).toBe(true);
    first.points[0].name = "已修改";
    first.edges[0].color = "#ffffff";
    expect(next.points[0]).toMatchObject({ name: "鼻", color: "#ff6600" });
    expect(next.edges[0].color).toBe("#000000");
  });
});
