import type { ProjectDetailDisplay } from "@/views/project-management/types";

const names = [
  "城市道路图像",
  "路口三维点云",
  "医学影像识别",
  "日间道路目标检测",
];
const statuses = ["RUNNING", "PROCESSING", "COMPLETED", "FAILED"] as const;
const dataTypes = ["IMAGE", "POINT_CLOUD", "MEDICAL", "IMAGE"];
const datasetIds = [3, 2, 1, 7];
const annotationTypes = [1, 2, 1, 1];

/** 补足第二页并保留原有项目编号，新增样例均有可打开的完整详情。 */
export const additionalProjectDetails: ProjectDetailDisplay[] = Array.from(
  { length: 14 },
  (_, index) => {
    const variant = index % names.length;
    return {
      projectId: 920001 + index,
      projectCode: `PJDEMO${920001 + index}`,
      projectName: `${names[variant]} ${String(index + 1).padStart(2, "0")}`,
      projectDesc: index % 3 === 0 ? "" : "用于样本标注及交叉复核",
      annotationTypeId: annotationTypes[variant]!,
      deadline: `2026-12-${String(10 + index).padStart(2, "0")}`,
      dataCount: 18 + datasetIds[variant]! - 1,
      batchSize: 10,
      projectStatus:
        statuses[(index + Math.floor(index / 4)) % statuses.length]!,
      iterationEnabled: false,
      ownerUserId: 1001,
      sceneId: variant === 2 ? 1 : 2,
      datasetId: datasetIds[variant]!,
      dataType: dataTypes[variant]!,
      annotatorUserIds: [1001],
      qualityUserIds: { first: [1002] },
      memberNames: { 1001: "林玥", 1002: "韩真" },
    };
  },
);
