import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import type { Dataset } from "@/api/dataset";
import type { DatasetDisplayRow } from "@/views/dataset-management/types";
import type { DatasetDisplayStatus } from "@/views/dataset-management/types";

/** 按 Dataset、Import、Upload 优先级生成列表业务状态。 */
export function getDatasetDisplayStatus(
  dataset: Dataset,
): DatasetDisplayStatus {
  const importRecord = dataset.importRecord;
  const uploadStatus = importRecord?.uploadStatus;
  if (dataset.status === "SUCCESS") return "ready";
  if (
    dataset.status === "CANCELLED" ||
    importRecord?.status === "CANCELLED" ||
    uploadStatus === "ABORTING" ||
    uploadStatus === "ABORTED"
  )
    return "cancelled";
  // 上传会话失败优先归入上传失败，避免同时存在 Dataset FAILED 时误报为处理失败。
  if (uploadStatus === "FAILED" || uploadStatus === "EXPIRED")
    return "uploadFailed";
  if (dataset.status === "FAILED" || importRecord?.status === "FAILED")
    return "processingFailed";
  if (importRecord?.status === "RUNNING") {
    return importRecord.phase === "PREPARING_SOURCE"
      ? "validating"
      : "processing";
  }
  if (uploadStatus === "COMPLETING") return "processing";
  if (uploadStatus === "COMPLETED" && importRecord?.status === "WAITING_UPLOAD")
    return "validating";
  if (uploadStatus === "INITIALIZING" || uploadStatus === "UPLOADING")
    return "uploading";
  return "pendingUpload";
}

/** 将接口集合复制为列表展示行，避免页面意外修改 Store 数据。 */
export function buildDatasetDisplayRows(
  datasets: readonly Dataset[],
  statusLabels: Record<DatasetDisplayStatus, string>,
): DatasetDisplayRow[] {
  return datasets.map((dataset) => ({
    ...dataset,
    // 说明允许为空，列表统一以短横线表达未填写状态。
    descriptionDisplay: dataset.description?.trim() || DEFAULT_EMPTY_TEXT,
    displayStatus: getDatasetDisplayStatus(dataset),
    statusDisplay: statusLabels[getDatasetDisplayStatus(dataset)],
  }));
}

/** 判断列表当前状态是否允许进入进度或数据集详情。 */
export function canViewDataset(status: DatasetDisplayStatus): boolean {
  return !["cancelled", "uploadFailed", "processingFailed"].includes(status);
}

/** 判断查看操作是否应打开上传任务列表，而不是进入数据集详情。 */
export function shouldViewUploadTasks(status: DatasetDisplayStatus): boolean {
  return ["pendingUpload", "uploading", "validating", "processing"].includes(
    status,
  );
}

/** 删除只对上传前、中断或失败状态开放。 */
export function canDeleteDataset(status: DatasetDisplayStatus): boolean {
  return [
    "pendingUpload",
    "uploading",
    "cancelled",
    "uploadFailed",
    "processingFailed",
  ].includes(status);
}

/** 待上传和上传中删除前必须先停止本地任务并调用取消接口。 */
export function shouldCancelUploadBeforeDelete(
  status: DatasetDisplayStatus,
): boolean {
  return ["pendingUpload", "uploading"].includes(status);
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
    [row.name, row.description ?? "", row.dataType].some((value) =>
      value.toLocaleLowerCase().includes(normalizedKeyword),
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
