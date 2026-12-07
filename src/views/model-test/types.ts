import type { ModelTestResultRecord } from "@/api/model-test";

/** 解析后的单条检测框与属性信息，同时服务于 Canvas 绘图与详情展示。 */
export interface ParsedAnnotationTarget {
  label: string;
  bbox: [number, number, number, number];
  attributes: Array<readonly [string, string]>;
  raw: Record<string, unknown>;
}

/** 表格展示行：在保留原始业务字段的基础上补充仅用于展示的格式化字段。 */
export interface ModelTestTableRow extends ModelTestResultRecord {
  elapsedMsDisplay: string;
  annotationJsonDisplay: string;
  targetCount: number;
}

/** 本地选择待测试的图片文件项，预览 URL 由页面生命周期统一释放。 */
export interface LocalUploadImageItem {
  uid: string;
  file: File;
  filePath: string;
  previewUrl: string;
  sizeText: string;
  dimensionsText?: string;
}

/** 从返回 JSON 动态提取的表格列定义与行数据。 */
export interface DynamicJsonTableData {
  columns: Array<{
    key: string;
    title: string;
    dataIndex: string;
  }>;
  rows: Array<Record<string, string | number>>;
}
