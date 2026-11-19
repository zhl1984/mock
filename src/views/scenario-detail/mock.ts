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
