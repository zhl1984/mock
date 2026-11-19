import type { ScenarioOverview } from "@/api/scenario";

/** 详情设计稿的静态指标；正式接入时以当前路由 ID 查询总览接口替换。 */
export const scenarioOverviewMock: Pick<
  ScenarioOverview,
  "storageBytes" | "projectCount" | "taskCount" | "iterationModelCount"
> = {
  storageBytes: 0,
  projectCount: 0,
  taskCount: 0,
  iterationModelCount: 0,
};

export interface ScenarioDatasetMock {
  id: string;
  name: string;
  description: string;
  type: string;
  association: string;
  size: string;
  samples: string;
  projectCount: number;
  createdAt: string;
  updatedAt: string;
}

/** 数据资产设计稿的演示数据，与真实数据集接口隔离。 */
export const scenarioDatasetMock: ScenarioDatasetMock[] = [
  {
    id: "urban-multisensor",
    name: "武汉城区多传感器路测数据集",
    description:
      "覆盖早晚高峰、复杂路口与高架汇入场景，已完成 Camera、LiDAR、Radar 时间同步。",
    type: "多传感器路测",
    association: "武汉城区自动驾驶",
    size: "4.82 TB",
    samples: "128,640",
    projectCount: 4,
    createdAt: "2026-08-12",
    updatedAt: "08-31 16:06",
  },
  {
    id: "night-rain-clip",
    name: "苏州夜间与雨雾场景 Clip 库",
    description:
      "聚焦低照度、强反光、雨雾遮挡等困难样本，包含连续 20 秒时序 Clip。",
    type: "场景 Clip",
    association: "苏州夜间与雨雾场景",
    size: "1.76 TB",
    samples: "38,620",
    projectCount: 2,
    createdAt: "2026-08-15",
    updatedAt: "08-31 16:06",
  },
  {
    id: "highway-tracking",
    name: "长三角高速 4D Tracking 数据集",
    description: "面向高速跟车、变道、匝道汇入与施工路段的长时序目标跟踪。",
    type: "4D Tracking",
    association: "长三角高速",
    size: "3.12 TB",
    samples: "76,240",
    projectCount: 3,
    createdAt: "2026-08-16",
    updatedAt: "08-31 16:06",
  },
  {
    id: "bev-occupancy",
    name: "BEV Occupancy 稀疏场景样本库",
    description:
      "覆盖遮挡、异形车辆与非结构化道路，部分序列待补齐 IMU 标定参数。",
    type: "BEV Occupancy",
    association: "稀疏场景",
    size: "986 GB",
    samples: "21,480",
    projectCount: 1,
    createdAt: "2026-08-18",
    updatedAt: "08-31 16:06",
  },
];

/** 项目页状态独立于真实接口，覆盖设计稿中的四种阶段。 */
export type ScenarioProjectStatus =
  | "pending"
  | "running"
  | "reviewing"
  | "completed";
export interface ScenarioProjectMock {
  id: string;
  name: string;
  creator: string;
  productionPlan: string;
  dataCount: number;
  workflow: string | null;
  qualityScore: number;
  progress: number;
  status: ScenarioProjectStatus;
  updatedAt: string;
  type: string;
  association: string;
}
/** 统计为设计稿快照，不与包含待开始记录的列表做聚合。 */
export const scenarioProjectMetricsMock = {
  total: 4,
  running: 2,
  reviewing: 1,
  completed: 1,
  average: 66,
};
/** 仅供场景详情 UI 演示，不携带真实项目编码或发起项目请求。 */
export const scenarioProjectsMock: ScenarioProjectMock[] = [
  {
    id: "acceptance",
    name: "持久化验收项目-1019",
    creator: "赵敏",
    productionPlan: "4D Tracking",
    dataCount: 0,
    workflow: null,
    qualityScore: 0,
    progress: 0,
    status: "pending",
    updatedAt: "2026/10/19 18:41:23",
    type: "验收",
    association: "持久化验收",
  },
  {
    id: "urban-3d",
    name: "武汉城区 3D 感知数据项目",
    creator: "赵敏",
    productionPlan: "3D 感知",
    dataCount: 128640,
    workflow: null,
    qualityScore: 92,
    progress: 72,
    status: "running",
    updatedAt: "今天 10:36",
    type: "3D 感知",
    association: "武汉城区",
  },
  {
    id: "highway-4d",
    name: "高速场景 4D Tracking 数据项目",
    creator: "李明远",
    productionPlan: "4D Tracking",
    dataCount: 76240,
    workflow: null,
    qualityScore: 88,
    progress: 54,
    status: "reviewing",
    updatedAt: "今天 09:52",
    type: "4D Tracking",
    association: "高速场景",
  },
  {
    id: "occupancy",
    name: "Occupancy 长尾场景数据项目",
    creator: "周辰",
    productionPlan: "Occupancy",
    dataCount: 21480,
    workflow: null,
    qualityScore: 85,
    progress: 38,
    status: "running",
    updatedAt: "昨天 20:18",
    type: "Occupancy",
    association: "长尾场景",
  },
  {
    id: "camera-2d",
    name: "Camera 2D Detection Benchmark",
    creator: "徐静",
    productionPlan: "2D Detection",
    dataCount: 38620,
    workflow: null,
    qualityScore: 98,
    progress: 100,
    status: "completed",
    updatedAt: "08-30 15:40",
    type: "2D Detection",
    association: "Camera",
  },
];

/** 场景任务静态数据与真实任务接口隔离，字段保留原始值用于筛选排序。 */
export interface ScenarioTaskMock {
  deadline: string;
  createdAt: string;
  id: string;
  name: string;
  type: "annotation" | "review";
  project: string;
  operator: string;
  samples: number;
  progress: number;
  status: "pending" | "running" | "completed";
}
/** 统计是设计稿快照，不从当前五条演示记录聚合。 */
export const scenarioTaskMetricsMock = {
  total: 1693,
  pending: 24,
  running: 168,
  completed: 326,
  risk: 56,
};
export const scenarioTasksMock: ScenarioTaskMock[] = [
  {
    id: "clip-032",
    deadline: "09-05 18:00",
    createdAt: "09-01 09:20",
    name: "江汉路口 Clip-032 批次 3D 框标注",
    type: "annotation",
    project: "武汉城区 3D 感知数据项目",
    operator: "点云一组",
    samples: 3200,
    progress: 72,
    status: "running",
  },
  {
    id: "highway-review",
    deadline: "09-06 18:00",
    createdAt: "09-02 09:20",
    name: "高速匝道目标轨迹一致性质检",
    type: "review",
    project: "高速场景 4D Tracking 数据项目",
    operator: "高级质检组",
    samples: 1860,
    progress: 41,
    status: "running",
  },
  {
    id: "night-rework",
    deadline: "09-07 18:00",
    createdAt: "09-03 09:20",
    name: "夜雨场景低置信度样本返修",
    type: "review",
    project: "武汉城区 3D 感知数据项目",
    operator: "困难样本组",
    samples: 428,
    progress: 36,
    status: "running",
  },
  {
    id: "bev-review",
    deadline: "09-08 18:00",
    createdAt: "09-04 09:20",
    name: "BEV 可行驶区域语义分割复核",
    type: "review",
    project: "Occupancy 长尾场景数据项目",
    operator: "分割二组",
    samples: 5400,
    progress: 100,
    status: "completed",
  },
  {
    id: "camera-review",
    deadline: "09-09 18:00",
    createdAt: "09-05 09:20",
    name: "Camera 2D 检测预标注结果审核",
    type: "review",
    project: "Camera 2D Detection Benchmark",
    operator: "视觉审核组",
    samples: 2680,
    progress: 0,
    status: "pending",
  },
];
