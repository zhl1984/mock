import data from "./skeleton-preset-data.json";
import utils from "@/utils";
import {
  DEFAULT_SKELETON_EDGE_COLOR,
  type SkeletonConfig,
  type SkeletonPosition,
} from "./skeleton-model";

// 工作表名称、中文点名及点顺序来自文档/骨骼点.xlsx，随项目发布，无需运行时读取文件。
export const SKELETON_PRESET_NAMES = data.map((preset) => preset.name);
export const CUSTOM_SKELETON_PRESET = "custom";

// 原表没有坐标及边：以800×400逻辑画布提供可编辑的人体正面初始布局。
const positions: Record<string, SkeletonPosition> = {
  头顶: { x: 400, y: 22 },
  头颈: { x: 400, y: 58 },
  颈: { x: 400, y: 92 },
  上颈: { x: 400, y: 80 },
  鼻: { x: 400, y: 62 },
  左眼: { x: 385, y: 48 },
  右眼: { x: 415, y: 48 },
  左耳: { x: 370, y: 62 },
  右耳: { x: 430, y: 62 },
  左肩: { x: 340, y: 112 },
  右肩: { x: 460, y: 112 },
  左肘: { x: 290, y: 164 },
  右肘: { x: 510, y: 164 },
  左腕: { x: 245, y: 218 },
  右腕: { x: 555, y: 218 },
  胸腔中心: { x: 400, y: 134 },
  骨盆中心: { x: 400, y: 226 },
  髋部中点: { x: 400, y: 226 },
  左髋: { x: 355, y: 226 },
  右髋: { x: 445, y: 226 },
  左膝: { x: 345, y: 292 },
  右膝: { x: 455, y: 292 },
  左踝: { x: 335, y: 356 },
  右踝: { x: 465, y: 356 },
  左大脚趾: { x: 310, y: 380 },
  左小脚趾: { x: 297, y: 371 },
  左脚跟: { x: 345, y: 373 },
  右大脚趾: { x: 490, y: 380 },
  右小脚趾: { x: 503, y: 371 },
  右脚跟: { x: 455, y: 373 },
};
type Connection = [string, string];
const limbs: Connection[] = [
  ["左肩", "左肘"],
  ["左肘", "左腕"],
  ["右肩", "右肘"],
  ["右肘", "右腕"],
  ["左髋", "左膝"],
  ["左膝", "左踝"],
  ["右髋", "右膝"],
  ["右膝", "右踝"],
];
const face: Connection[] = [
  ["鼻", "左眼"],
  ["鼻", "右眼"],
  ["左眼", "左耳"],
  ["右眼", "右耳"],
];

/** 各预设只连接表中存在的解剖点；不增加未在工作表列出的辅助点。 */
function presetConnections(name: string): Connection[] {
  if (name.startsWith("LSP")) {
    const neck = name === "LSP 13 点" ? "头颈" : "颈";
    return [
      ...limbs,
      [neck, "左肩"],
      [neck, "右肩"],
      ["左肩", "左髋"],
      ["右肩", "右髋"],
      ["左髋", "右髋"],
      ...(name === "LSP 14 点" ? [["颈", "头顶"] as Connection] : []),
    ];
  }
  if (name === "MPII 16 点") {
    return [
      ...limbs,
      ["头顶", "上颈"],
      ["上颈", "胸腔中心"],
      ["胸腔中心", "骨盆中心"],
      ["胸腔中心", "左肩"],
      ["胸腔中心", "右肩"],
      ["骨盆中心", "左髋"],
      ["骨盆中心", "右髋"],
    ];
  }
  if (name === "COCO 17 点") {
    return [
      ...limbs,
      ...face,
      ["左眼", "右眼"],
      ["左耳", "左肩"],
      ["右耳", "右肩"],
      ["左肩", "右肩"],
      ["左肩", "左髋"],
      ["右肩", "右髋"],
      ["左髋", "右髋"],
    ];
  }
  return [
    ...limbs,
    ...face,
    ["鼻", "颈"],
    ["颈", "左肩"],
    ["颈", "右肩"],
    ["颈", "髋部中点"],
    ["髋部中点", "左髋"],
    ["髋部中点", "右髋"],
    ["左踝", "左大脚趾"],
    ["左大脚趾", "左小脚趾"],
    ["左踝", "左脚跟"],
    ["右踝", "右大脚趾"],
    ["右大脚趾", "右小脚趾"],
    ["右踝", "右脚跟"],
  ];
}

/** 每次加载生成独立配置和ID，点复制当前标签色、边默认黑色，不污染其他标签或预设。 */
export function createSkeletonPreset(
  name: string,
  color: string,
): SkeletonConfig | undefined {
  const preset = data.find((item) => item.name === name);
  if (!preset) return;
  const points = preset.points.map((name) => ({
    id: utils.createUUID(),
    name,
    color,
    ...positions[name],
  }));
  const byName = new Map(points.map((point) => [point.name, point.id]));
  const edges = presetConnections(name).map(([start, end]) => ({
    id: utils.createUUID(),
    startId: byName.get(start)!,
    endId: byName.get(end)!,
    color: DEFAULT_SKELETON_EDGE_COLOR,
  }));
  return { points, edges, showNames: true };
}
