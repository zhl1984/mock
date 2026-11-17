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

// 模型类别只复用配色，不改模型原始类别或自动关联业务标签模板。
const modelLabelColorAliases: Record<string, string> = {
  car: "小轿车",
  traffic_sign: "公交车",
  barrier: "行人",
};

/** 返回既有标签配色；模型类别共享调色板，未配置类别保持原回退颜色。 */
export function getImageAnnotationLabelColor(label: string): string {
  return (
    imageAnnotationLabelColors[label] ??
    imageAnnotationLabelColors[modelLabelColorAliases[label] ?? ""] ??
    "#00d2aa"
  );
}
