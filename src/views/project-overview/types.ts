/** 图表分桶。label 由页面按 key 翻译，percentage 保留接口百分比字符串。 */
export interface ProjectOverviewChartItem {
  key: string;
  label: string;
  count: number;
  percentage: string | null;
}
