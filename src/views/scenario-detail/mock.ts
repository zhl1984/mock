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
