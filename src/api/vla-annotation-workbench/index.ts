import { readMockStorage, compareAndSwapMockStorage } from "@/api/mock-storage";
import { isVlaSample } from "./validation";
import { allIssues } from "../../../designs/vla-workbench-v2/model.mjs";
import type { VlaSample, VlaTask } from "./types";
export type { VlaSample, VlaTask } from "./types";
export { isVlaSample } from "./validation";
const tasks = ["project-task-1", "project-task-3", "project-task-5"];

/** 只绑定已授权的设计项目及现有三个标注任务，避免任意地址生成演示结果。 */
function storageKey(projectId: string, taskId: string): string {
  if (projectId !== "PJLOCAL9009" || !tasks.includes(taskId))
    throw new Error("不支持的 VLA 演示任务");
  return `vla-annotation:${projectId}:${taskId}`;
}
/** 两条完整场景样本的身份及采集数据固定；损坏文件不能退回另一份种子。 */
export function isVlaTask(value: unknown): value is VlaTask {
  if (
    !value ||
    typeof value !== "object" ||
    !("schemaVersion" in value) ||
    value.schemaVersion !== 2 ||
    !("samples" in value) ||
    !Array.isArray(value.samples) ||
    value.samples.length !== 2
  )
    return false;
  return value.samples.every(
    (s: unknown, i: number) =>
      isVlaSample(s) && s.itemId === `project-sample-${i + 1}`,
  );
}
/** 按项目/任务读取两条独立场景样本；本地文件、静态部署均经统一mock-storage。 */
export async function loadVlaTask(
  projectId: string,
  taskId: string,
): Promise<VlaTask> {
  const task = await readMockStorage(storageKey(projectId, taskId), isVlaTask);
  if (!task) throw new Error("VLA 演示数据缺失，请检查部署样例");
  return task;
}
/** 保存当前样本，保留其他样本；校验通过且存储完成后才返回保存结果。 */
export async function saveVlaSample(
  projectId: string,
  taskId: string,
  sample: VlaSample,
): Promise<VlaSample> {
  if (!isVlaSample(sample)) throw new Error("VLA 标注数据格式无效");
  // 文件服务原子比较整任务版本；其他样本发生变更时才重试合并。
  let initialSample: string | undefined;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const task = await loadVlaTask(projectId, taskId);
    const expected = structuredClone(task);
    const index = task.samples.findIndex((s) => s.itemId === sample.itemId);
    const previous = task.samples[index];
    if (!previous || previous.submitted)
      throw new Error("样本不存在或已提交锁定");
    const baseline = JSON.stringify(previous);
    if (initialSample !== undefined && initialSample !== baseline)
      throw new Error("当前样本已在其他页面更新，请重新打开后再保存");
    initialSample = baseline;
    // 标注只能改变标注字段，不能替换采集来源或串改样本身份。
    for (const key of [
      "source",
      "media",
      "episodeId",
      "durationMs",
      "name",
    ] as const) {
      if (JSON.stringify(previous[key]) !== JSON.stringify(sample[key]))
        throw new Error("不能修改原始采集信息");
    }
    if (sample.submitted && allIssues(sample).some((i) => i.level === "error"))
      throw new Error("请完成标注及人工核对后提交");
    task.samples[index] = structuredClone(sample);
    if (
      await compareAndSwapMockStorage(
        storageKey(projectId, taskId),
        expected,
        task,
      )
    )
      return structuredClone(sample);
  }
  throw new Error("其他页面正在更新此任务，请稍后重试");
}
