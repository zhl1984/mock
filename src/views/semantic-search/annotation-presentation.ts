import type {
  DetectionCategory,
  RoadTagKey,
} from "@/api/semantic-search/annotation";

/** 检测框和目标列表共用项目主题色，不新增独立颜色体系。 */
export const detectionColors: Record<DetectionCategory, string> = {
  car: "var(--dm-primary)",
  traffic_sign: "var(--dm-success)",
  barrier: "var(--dm-warning)",
};

/** 枚举并列值用于胶囊展示；四项叙述字段保持整段，不改写模型原始结果。 */
export function getAnnotationTagDisplay(key: RoadTagKey, value?: string) {
  const text = value?.trim() || "--";
  const narrative = [
    "drivableArea",
    "riskFactors",
    "sceneDescription",
    "uncertainty",
  ].includes(key);
  if (narrative) return { text, values: [] as string[], narrative };
  const values: string[] = [];
  let current = "";
  let depth = 0;
  // 括号里的斜杠或逗号属于补充说明，不应切成半个胶囊。
  for (const character of text) {
    if ("（([【".includes(character)) depth++;
    if ("）)]】".includes(character)) depth = Math.max(0, depth - 1);
    if (depth === 0 && /[、,，;；|｜/\n]/u.test(character)) {
      if (current.trim()) values.push(current.trim());
      current = "";
    } else current += character;
  }
  if (current.trim()) values.push(current.trim());
  return { text, values: [...new Set(values)], narrative };
}
