import type { Dataset } from "@/api/dataset";

/** 页面列表行保留接口原始字段，并补充仅用于界面展示的字段。 */
export type DatasetDisplayRow = Dataset & {
  dataTypeDisplay: string;
  /** 类型筛选使用的业务编码，兼容同类历史视频记录。 */
  dataTypeFilter: string;
  descriptionDisplay: string;
  datasetIdDisplay: string;
  createdByDisplay: string;
  createdAtDisplay: string;
  /** 按设计稿状态体系映射后的展示状态文案。 */
  statusDisplay: string;
  /** 样本数量的千分位展示文案。 */
  itemCountDisplay: string;
};
