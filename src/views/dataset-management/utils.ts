import type { Dataset } from "@/api/dataset";
import type { DatasetDisplayRow } from "@/views/dataset-management/types";

/** 将接口数据转换为当前列表所需的展示模型。 */
export function buildDatasetDisplayRows(
  datasets: readonly Dataset[],
): DatasetDisplayRow[] {
  return datasets.map((dataset) => ({
    ...dataset,
    projectReferenceCount: 0,
    sampleCount: 0,
    version: "1.0.0",
  }));
}

/** 按名称、描述和类型筛选数据集，空关键字保留全部数据。 */
export function filterDatasetRows(
  rows: readonly DatasetDisplayRow[],
  keyword: string,
): DatasetDisplayRow[] {
  const normalizedKeyword = keyword.trim().toLocaleLowerCase();

  // 空搜索条件表示恢复完整目录，不额外复制或改变行内容。
  if (!normalizedKeyword) {
    return [...rows];
  }

  return rows.filter((row) =>
    [row.name, row.description, row.type].some((value) =>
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
  // 非法页码回退到第一页，避免产生负数切片位置。
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize;

  return rows.slice(start, start + safePageSize);
}
