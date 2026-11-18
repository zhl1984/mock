export { resolveSampleImageUrl } from "@/api/dataset-image-url";

/**
 * 按分页位置推导样本在数据集内的全局编号，保证跨页连续。
 *
 * @param index 样本在当前页内的下标，从 0 开始。
 * @param page 当前页码，从 1 开始。
 * @param pageSize 每页数量。
 * @returns 从 1 开始的全局编号；页码或页大小非法时按最小有效值兜底。
 */
export function buildSampleNo(
  index: number,
  page: number,
  pageSize: number,
): number {
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const safeIndex = Math.max(0, index);
  return (safePage - 1) * safePageSize + safeIndex + 1;
}
