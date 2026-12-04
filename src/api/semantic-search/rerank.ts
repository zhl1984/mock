import { i18n } from "@/locales";
import { remoteRequest } from "./remote";
import type { RerankTask } from "./types";
const statuses = new Set([
  "queued",
  "running",
  "pausing",
  "paused",
  "done",
  "partial",
  "failed",
]);
/** 只接收完整且属于当前账号的任务；异常计数不能被展示为真实进度。 */
function validate(value: unknown, userId: string, taskId?: string): RerankTask {
  const task = value as RerankTask | null;
  if (
    !task ||
    typeof task.id !== "string" ||
    !task.id ||
    (taskId && task.id !== taskId) ||
    task.userId !== userId ||
    typeof task.searchId !== "string" ||
    !statuses.has(task.status) ||
    !Array.isArray(task.sampleIds) ||
    task.sampleIds.some((id) => typeof id !== "string") ||
    !Number.isInteger(task.total) ||
    task.total < 1 ||
    task.total > 100 ||
    task.total !== task.sampleIds.length ||
    new Set(task.sampleIds).size !== task.total ||
    !Array.isArray(task.results) ||
    !Array.isArray(task.failures) ||
    !Number.isInteger(task.completed) ||
    (task.workflowVersionId !== undefined &&
      (!Number.isInteger(task.workflowVersionId) ||
        task.workflowVersionId < 1 ||
        !["image", "text"].includes(task.inputType ?? "") ||
        typeof task.sent !== "number" ||
        !Number.isInteger(task.sent) ||
        task.sent < task.results.length ||
        task.sent > task.total ||
        !Array.isArray(task.skipped))) ||
    (task.skipped !== undefined && !Array.isArray(task.skipped)) ||
    task.completed !==
      task.results.length +
        task.failures.length +
        (task.skipped?.length ?? 0) ||
    task.completed > task.total ||
    (task.workflowId !== undefined &&
      (typeof task.workflowId !== "string" ||
        !/^WF-[a-zA-Z0-9-]{1,64}$/.test(task.workflowId) ||
        !task.workflowVersionId)) ||
    typeof task.model !== "string" ||
    !task.model.trim() ||
    typeof task.revision !== "string" ||
    !task.revision.trim() ||
    !(
      task.threshold === null ||
      (typeof task.threshold === "number" &&
        Number.isFinite(task.threshold) &&
        task.threshold >= 0 &&
        task.threshold <= 1)
    )
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  // 每个成员只出现一次，且只能属于该任务的原始范围。
  const seen = new Set<string>();
  for (const item of [
    ...task.results,
    ...task.failures,
    ...(task.skipped ?? []),
  ]) {
    if (
      !item ||
      !task.sampleIds.includes(item.sampleId) ||
      seen.has(item.sampleId)
    )
      throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
    seen.add(item.sampleId);
  }
  if (
    task.results.some(
      (item) =>
        typeof item.rerankScore !== "number" ||
        !Number.isFinite(item.rerankScore) ||
        item.rerankScore < 0 ||
        item.rerankScore > 1,
    ) ||
    [...task.failures, ...(task.skipped ?? [])].some(
      (item) => typeof item.reason !== "string" || !item.reason,
    ) ||
    (task.activeSampleId !== null &&
      (!task.sampleIds.includes(task.activeSampleId) ||
        seen.has(task.activeSampleId)))
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return task;
}
/** 发起本次快照的选中范围；服务端复用已完成任务，不重复评分。 */
export async function startRerank(
  userId: string,
  searchId: string,
  sampleIds: string[],
  threshold: number | null,
  annotationPrompt?: string | null,
  source?: { selected: boolean; snapshotIds: readonly string[] },
) {
  const task = validate(
    await remoteRequest(
      "POST",
      `/searches/${encodeURIComponent(searchId)}/rerank`,
      {
        userId,
        sampleIds,
        threshold,
        annotationPrompt,
        ...(source && {
          selectionMode: source.selected ? "selected" : "default",
        }),
      },
    ),
    userId,
  );
  // Only a task that will annotate needs a server-confirmed prompt snapshot.
  if (annotationPrompt && !task.annotationPromptVersion)
    throw new Error(i18n.global.t("semanticSearch.scenePromptUpgradeRequired"));
  // Published candidate rules may change the batch, but never its source snapshot.
  const respectsScope =
    task.workflowId && source
      ? task.sampleIds.every((id) => source.snapshotIds.includes(id))
      : task.sampleIds.length === sampleIds.length &&
        task.sampleIds.every((id) => sampleIds.includes(id));
  if (task.searchId !== searchId || !respectsScope)
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return task;
}
/** 获取真实任务进度，GET不会重新触发模型。 */
export async function getRerankTask(userId: string, id: string) {
  return validate(
    await remoteRequest(
      "GET",
      `/rerank-tasks/${encodeURIComponent(id)}?userId=${encodeURIComponent(userId)}`,
    ),
    userId,
    id,
  );
}
/** 协作停止在当前图片完成后生效，保留已完成及待处理项。 */
export async function pauseRerank(userId: string, id: string) {
  return validate(
    await remoteRequest(
      "POST",
      `/rerank-tasks/${encodeURIComponent(id)}/pause`,
      { userId },
    ),
    userId,
    id,
  );
}
/** 继续未处理项，或明确仅重试失败项；成功分数不重算。 */
export async function resumeRerank(
  userId: string,
  id: string,
  retryFailed = false,
) {
  return validate(
    await remoteRequest(
      "POST",
      `/rerank-tasks/${encodeURIComponent(id)}/resume`,
      { userId, retryFailed },
    ),
    userId,
    id,
  );
}
/** 过滤门槛只写入快照，不发起模型推理。 */
export async function updateRerankThreshold(
  userId: string,
  id: string,
  threshold: number | null,
) {
  return validate(
    await remoteRequest(
      "PUT",
      `/rerank-tasks/${encodeURIComponent(id)}/threshold`,
      { userId, threshold },
    ),
    userId,
    id,
  );
}
