import type { DetectionCategory } from "@/api/semantic-search/annotation";

/** 检测框和目标列表共用项目主题色，不新增独立颜色体系。 */
export const detectionColors: Record<DetectionCategory, string> = {
  car: "var(--dm-primary)",
  traffic_sign: "var(--dm-success)",
  barrier: "var(--dm-warning)",
};
