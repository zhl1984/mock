import {
  dimensions,
  type Dimension,
  type ClipSample,
  type RoundSnapshot,
} from "./model";

// 当前迭代统一强调色，与历史轮次归属色分离。
export const activeSelection = { color: "#d9364f", halo: "#ff6275" } as const;

export const candidateColor = "#c7cfda";
export const darkCandidateColor = "#586b85";
export const selectedColor = "#2B6DE5";
/** 历史已选样统一蓝色，未入选保持候选色；当前新增红色由绘制层优先处理。 */
export function pointColor(
  sample: ClipSample,
  snapshot: RoundSnapshot,
): string {
  return snapshot.samples[sample.id]?.status === "annotated"
    ? selectedColor
    : candidateColor;
}

// 标签颜色不使用红色，避免与正在迭代的新增样本混淆。
const labelPalette = [
  "#7e96b7",
  "#74a6ad",
  "#7ca792",
  "#b5a36d",
  "#a193b8",
] as const;
/** 枚举索引来自固定字典，筛选数量或显示顺序变化不改变颜色。 */
export function labelColor(dimension: Dimension, value: string): string {
  const values: readonly string[] = dimensions.find(
    (item) => item.key === dimension,
  )!.values;
  return labelPalette[
    Math.max(0, values.indexOf(value)) % labelPalette.length
  ]!;
}
