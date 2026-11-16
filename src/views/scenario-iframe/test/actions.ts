import type { ScenarioCollectedData } from "@/views/scenario-iframe/messages/scenario";

/** 只校验收集结果，不执行任何 API 写入；错误文案由页面国际化。 */
export function validateCollection(
  results: ScenarioCollectedData[],
  requiredIndexes: number[],
): void {
  if (
    !results.length ||
    requiredIndexes.some(
      (index) =>
        index < 0 || !results.some((result) => result.iframeId === index),
    )
  ) {
    throw new Error("scenarioWorkbench.missingParticipants");
  }
  for (const result of results) {
    // 面板的业务错误保留原文，不用成功状态覆盖校验失败。
    if (result.status === false)
      throw new Error(result.message || "scenarioWorkbench.invalidResult");
    if (
      !result.data ||
      typeof result.data !== "object" ||
      Array.isArray(result.data)
    ) {
      throw new Error("scenarioWorkbench.invalidResult");
    }
    const data = result.data as Record<string, unknown>;
    const partitions = ["GLOBAL", "FRAME", "SEGMENT"].filter((key) =>
      Object.hasOwn(data, key),
    );
    if (
      !partitions.length ||
      partitions.some((key) => !Array.isArray(data[key]))
    ) {
      throw new Error("scenarioWorkbench.invalidResult");
    }
  }
}
