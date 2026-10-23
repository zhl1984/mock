/** 绘制与对象属性共用标签选项，保持名称及顺序一致。 */
export const IMAGE_ANNOTATION_LABELS = [
  "小轿车",
  "公交车",
  "卡车",
  "行人",
  "摩托车",
];

const imageAnnotationLabelColors: Record<string, string> = {
  小轿车: "#2f80ed",
  公交车: "#27ae60",
  卡车: "#9b51e0",
  摩托车: "#eb5757",
  // 兼容已有标注数据的车辆分类，保留原蓝色。
  车辆: "#2f80ed",
  行人: "#f2994a",
};

/** 返回标注标签的显示颜色，未配置的标签沿用工作台青绿色。 */
export function getImageAnnotationLabelColor(label: string): string {
  return imageAnnotationLabelColors[label] ?? "#00d2aa";
}
