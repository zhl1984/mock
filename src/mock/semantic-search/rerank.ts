import utils from "@/utils";
import type { RerankTask } from "@/api/semantic-search/types";
import { loadSearchState, mutateSearchState } from "./state";
const tasks = new Map<string, RerankTask>();
let sequence = 0;

/** 阈值限制沿用真实业务契约，空值表示不筛除分数。 */
function validateThreshold(threshold: number | null): void {
  if (
    threshold !== null &&
    (!Number.isFinite(threshold) || threshold < 0 || threshold > 1)
  )
    throw new Error("重排阈值必须在 0 至 1 之间");
}
/** 任务必须属于当前用户，避免跨账号读取本地演示进度。 */
function findTask(userId: string, id: string): RerankTask {
  const task = tasks.get(id);
  if (!task || task.userId !== userId) throw new Error("未找到重排任务");
  return task;
}
/** 将任务状态关联回原检索快照，切换列表时仍可恢复当前会话结果。 */
async function saveTask(task: RerankTask): Promise<RerankTask> {
  return mutateSearchState((state) => {
    const snapshot = state.histories.find(
      (item) => item.id === task.searchId && item.userId === task.userId,
    );
    if (snapshot) snapshot.rerank = utils.cloneDeep(task);
    return utils.cloneDeep(task);
  });
}
/** 为选中快照创建独立模拟任务，保留逐步完成和暂停/继续体验。 */
export async function startLocalRerank(
  userId: string,
  searchId: string,
  sampleIds: string[],
  threshold: number | null,
  annotationPrompt?: string | null,
): Promise<RerankTask> {
  validateThreshold(threshold);
  const snapshot = (await loadSearchState()).histories.find(
    (item) => item.id === searchId && item.userId === userId,
  );
  if (
    !snapshot ||
    !sampleIds.length ||
    sampleIds.length > 100 ||
    new Set(sampleIds).size !== sampleIds.length ||
    sampleIds.some((id) => !snapshot.hits.some((hit) => hit.sampleId === id))
  )
    throw new Error("重排范围无效");
  const task: RerankTask = {
    id: `mock-rerank-${++sequence}`,
    searchId,
    userId,
    status: "queued",
    sampleIds: [...sampleIds],
    results: [],
    failures: [],
    activeSampleId: null,
    completed: 0,
    total: sampleIds.length,
    model: "mock-reranker-v1",
    revision: "local-v1",
    threshold,
    annotationPromptVersion:
      annotationPrompt === undefined ? undefined : "local-v1",
  };
  tasks.set(task.id, task);
  return saveTask(task);
}
/** 每次轮询推进一批模拟结果，分数固定且可复现。 */
export async function getLocalRerank(
  userId: string,
  id: string,
): Promise<RerankTask> {
  const task = findTask(userId, id);
  if (task.status === "queued" || task.status === "running") {
    const end = Math.min(task.completed + 10, task.total);
    for (let index = task.completed; index < end; index += 1)
      task.results.push({
        sampleId: task.sampleIds[index]!,
        rerankScore: Math.round((0.95 - (index % 8) * 0.07) * 100) / 100,
      });
    task.completed = end;
    task.status = end === task.total ? "done" : "running";
  }
  return saveTask(task);
}
/** 暂停尚未完成的任务，保留已完成分数。 */
export async function pauseLocalRerank(
  userId: string,
  id: string,
): Promise<RerankTask> {
  const task = findTask(userId, id);
  if (task.status !== "done") task.status = "paused";
  return saveTask(task);
}
/** 继续未处理样本；只有失败重试才清理失败项。 */
export async function resumeLocalRerank(
  userId: string,
  id: string,
  retryFailed = false,
): Promise<RerankTask> {
  const task = findTask(userId, id);
  if (retryFailed) {
    task.failures = [];
    task.completed = task.results.length;
  }
  if (task.completed < task.total) task.status = "running";
  return saveTask(task);
}
/** 门槛修改只更新当前任务配置，保留已生成的模拟分数。 */
export async function updateLocalThreshold(
  userId: string,
  id: string,
  threshold: number | null,
): Promise<RerankTask> {
  validateThreshold(threshold);
  const task = findTask(userId, id);
  task.threshold = threshold;
  return saveTask(task);
}
