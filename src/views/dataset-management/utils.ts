import { formatDateTime } from "@/utils/format";
import { i18n } from "@/locales";
import type { Dataset } from "@/api/dataset";
import { VIDEO_DATASET_TYPE } from "@/api/dataset-type-codes";
import type { DatasetDisplayRow } from "@/views/dataset-management/types";

const families: Record<string, string> = {
  DICOM: "medical",
  MEDICAL: "medical",
  医疗: "medical",
  医学影像: "medical",
  LIDAR: "autonomous",
  POINT_CLOUD: "autonomous",
  POINT_CLOUD_FUSION: "autonomous",
  KITTI: "autonomous",
  NUSCENES: "autonomous",
  AUTONOMOUS: "autonomous",
  自驾: "autonomous",
  自动驾驶: "autonomous",
  点云: "autonomous",
  IMAGE: "image",
  IMAGES: "image",
  "2D图像": "image",
  图像: "image",
  图片: "image",
  VIDEO: "video",
  [VIDEO_DATASET_TYPE]: "video",
  EMBODIED_VIDEO: "video",
  视频: "video",
  音视频: "video",
};

/** 根据原始类型编码判断是否提供图像标注入口。 */
export function isImageDatasetType(value: string): boolean {
  return families[value.trim().toUpperCase()] === "image";
}

/** 按现有类型族生成中文显示，不改写接口编码；未知类型保持原值。 */
export function formatDatasetType(value: string | null | undefined): string {
  if (!value?.trim()) return "--";
  // 展示层只映射已知原始编码，不依赖导入请求模块或改写业务数据。
  const family = families[value.trim().toUpperCase()];
  return family ? i18n.global.t(`datasetImport.types.${family}`) : value;
}

/**
 * 后端数据集状态到设计稿状态文案的映射。
 * 后端暂只返回 SUCCESS/FAILED，无状态的导入记录视为待上传；
 * 其余设计稿状态待后端提供行级中间态后在此扩展。
 */
const DATASET_STATUS_DISPLAY_KEYS: Record<string, string> = {
  SUCCESS: "datasetManagement.datasetStatus.ready",
  FAILED: "datasetManagement.datasetStatus.process_failed",
};

/** 将接口状态映射为设计稿状态文案；空状态视为待上传。 */
export function buildDatasetStatusDisplay(status: Dataset["status"]): string {
  const key = status ? DATASET_STATUS_DISPLAY_KEYS[status] : undefined;
  return key
    ? i18n.global.t(key)
    : i18n.global.t("datasetManagement.datasetStatus.pending");
}

/** 将接口集合复制为列表展示行，避免页面意外修改 Store 数据。 */
export function buildDatasetDisplayRows(
  datasets: readonly Dataset[],
): DatasetDisplayRow[] {
  return datasets.map((dataset) => ({
    ...dataset,
    // 历史视频编码共用创建页的筛选项，原始类型仍用于业务请求。
    dataTypeFilter:
      families[dataset.dataType.trim().toUpperCase()] === "video"
        ? VIDEO_DATASET_TYPE
        : dataset.dataType,
    datasetIdDisplay: dataset.datasetCode || String(dataset.id),
    createdByDisplay: dataset.createdBy?.trim() || "-",
    createdAtDisplay: formatDateTime(dataset.createdAt),
    dataTypeDisplay: formatDatasetType(dataset.dataType),
    // 说明允许为空，列表统一以短横线表达未填写状态。
    descriptionDisplay: dataset.description?.trim() || "-",
    statusDisplay: buildDatasetStatusDisplay(dataset.status),
    itemCountDisplay: dataset.itemCount.toLocaleString("zh-CN"),
  }));
}

/** 按名称、说明和数据类型筛选数据集，空关键字保留全部数据。 */
export function filterDatasetRows(
  rows: readonly DatasetDisplayRow[],
  keyword: string,
): DatasetDisplayRow[] {
  const normalizedKeyword = keyword.trim().toLocaleLowerCase();
  // 空搜索条件表示恢复完整目录，不改变原行内容。
  if (!normalizedKeyword) return [...rows];
  return rows.filter((row) =>
    [row.name, row.description ?? "", row.dataType, row.dataTypeDisplay].some(
      (value) => value.toLocaleLowerCase().includes(normalizedKeyword),
    ),
  );
}

/** 根据当前页和每页数量截取前端分页数据。 */
export function paginateDatasetRows(
  rows: readonly DatasetDisplayRow[],
  page: number,
  pageSize: number,
): DatasetDisplayRow[] {
  // 非法页码和页大小回退到最小有效值，避免负数切片。
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize;
  return rows.slice(start, start + safePageSize);
}
