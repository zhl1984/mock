import utils from "@/utils";

/** 查询筛选后的分页，避免外部修改集合。 */
export function pageOf<T>(
  rows: T[],
  pageNo?: number | string,
  pageSize?: number | string,
  defaultSize = 20,
) {
  const page = Number(pageNo);
  const size = Number(pageSize);
  const current = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const limit = Number.isSafeInteger(size) && size > 0 ? size : defaultSize;
  return {
    pageNo: current,
    pageSize: limit,
    total: rows.length,
    list: utils.cloneDeep(rows.slice((current - 1) * limit, current * limit)),
  };
}

/** 在可搜索字段中查找关键字，空白输入等同于不筛选。 */
export function matches(
  keyword: string | undefined,
  ...fields: (string | null | undefined)[]
) {
  const term = keyword?.trim().toLowerCase();
  return !term || fields.some((field) => field?.toLowerCase().includes(term));
}

/** 查询实体；不存在时反馈给既有详情或表单状态。 */
export function requireRecord<T>(
  rows: readonly T[],
  predicate: (row: T) => boolean,
  message: string,
): T {
  const row = rows.find(predicate);
  if (!row) throw new Error(message);
  return row;
}
