import type { LlmPublishedResult } from "@/api/llm-image-project/types";

/** 数据集与样本共同限定正式结果范围；派生帧身份不做截断或推断。 */
export function filterPublishedResults<T extends LlmPublishedResult>(
  values: T[],
  datasetId: number,
  sampleId: string,
): T[] {
  return values.filter(
    (item) => item.datasetId === datasetId && item.sampleId === sampleId,
  );
}

/** 项目切换默认最新发布版本；版本选择固定到单条发布记录。 */
export function selectPublishedResult<T extends LlmPublishedResult>(
  values: T[],
  projectCode?: string,
  resultId?: string,
): T | null {
  // 不原地排序API快照；不同项目的版本号不可作为跨项目新旧依据。
  const candidates = values
    .filter((item) => !projectCode || item.projectCode === projectCode)
    .sort(
      (left, right) =>
        right.publishedAt.localeCompare(left.publishedAt) ||
        right.version - left.version,
    );
  return (
    candidates.find((item) => item.id === resultId) ?? candidates[0] ?? null
  );
}
