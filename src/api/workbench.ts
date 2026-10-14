/** 工作概览指标编码。页面按编码翻译，静态数据不写展示文案。 */
export type WorkbenchOverviewMetricKey =
  | "joinableProjects"
  | "claimableTasks"
  | "claimableAnnotationSamples"
  | "claimableQualitySamples"
  | "annotatedToday"
  | "qualityCheckedToday";

/** 单项数量。value 为原始计数，页面不做单位换算。 */
export interface WorkbenchOverviewMetric {
  key: WorkbenchOverviewMetricKey;
  value: number;
}

/** 我的工作概览。只包含当前用户可参与、可领取和今日已处理的数量。 */
export interface WorkbenchOverview {
  metrics: WorkbenchOverviewMetric[];
}

/**
 * 设计分支静态概览。
 * 顺序与工作台卡片从左到右一致，接口接入后由服务端决定顺序。
 */
const STATIC_WORKBENCH_OVERVIEW: WorkbenchOverview = {
  metrics: [
    { key: "joinableProjects", value: 6 },
    { key: "claimableTasks", value: 22 },
    { key: "claimableAnnotationSamples", value: 486 },
    { key: "claimableQualitySamples", value: 124 },
    { key: "annotatedToday", value: 48 },
    { key: "qualityCheckedToday", value: 20 },
  ],
};

/** 复制指标，避免页面改到模块内的静态原件。 */
function cloneOverview(overview: WorkbenchOverview): WorkbenchOverview {
  return {
    metrics: overview.metrics.map((item) => ({ ...item })),
  };
}

/**
 * 查询我的工作概览。
 * 当前不请求后端，固定返回设计静态数据；接口就绪后只替换本函数实现。
 * 返回指标编码和数量，不含展示文案。
 */
export function getWorkbenchOverviewApi(): Promise<WorkbenchOverview> {
  return Promise.resolve(cloneOverview(STATIC_WORKBENCH_OVERVIEW));
}
