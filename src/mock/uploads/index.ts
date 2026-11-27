import { computed, readonly, ref } from "vue";
import type { UploadTask } from "@/composables/upload/types";
import { countUnfinishedTasks } from "@/composables/upload/task";

const tasks = ref<UploadTask[]>([]);
const metadata = new Map<string, { lastModified: number }>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
let sequence = 0;

/** 清除单任务定时器，暂停或取消后不继续修改进度。 */
function stopTimer(id: string): void {
  clearTimeout(timers.get(id));
  timers.delete(id);
}
/** 定时推进本地模拟进度，完成后释放任务定时器。 */
function progress(id: string): void {
  stopTimer(id);
  const task = tasks.value.find((item) => item.id === id);
  if (!task || task.status !== "uploading") return;
  timers.set(
    id,
    setTimeout(() => {
      task.percent = Math.min(100, task.percent + 20);
      task.bytesUploaded = Math.round((task.bytesTotal * task.percent) / 100);
      if (task.percent === 100) {
        task.status = "completed";
        stopTimer(id);
      } else progress(id);
    }, 250),
  );
}
/** 加入会话内模拟队列，不保存或发送用户文件内容。 */
function addFile(file: File): string {
  const id = `mock-upload-${++sequence}`;
  metadata.set(id, { lastModified: file.lastModified });
  tasks.value.push({
    id,
    name: file.name,
    type: file.type,
    size: file.size,
    bytesTotal: file.size,
    bytesUploaded: 0,
    percent: 0,
    status: "uploading",
  });
  progress(id);
  return id;
}
/** 暂停与继续保持已完成字节数，已完成任务不重新上传。 */
function pauseResume(id: string): void {
  const task = tasks.value.find((item) => item.id === id);
  if (!task || task.status === "completed") return;
  task.status = task.status === "paused" ? "uploading" : "paused";
  if (task.status === "paused") stopTimer(id);
  else progress(id);
}
/** 重试继续未完成的本地任务，不连接真实上传端点。 */
async function retry(id: string): Promise<void> {
  const task = tasks.value.find((item) => item.id === id);
  if (!task || task.status === "completed") return;
  task.error = undefined;
  task.status = "uploading";
  progress(id);
}
/** 取消从队列移除，并释放定时器和元数据。 */
function cancel(id: string): void {
  stopTimer(id);
  metadata.delete(id);
  tasks.value = tasks.value.filter((item) => item.id !== id);
}
/** 重新选择只校验当前会话的原始文件元数据，不恢复跨刷新断点。 */
async function reselectFile(id: string, file: File): Promise<boolean> {
  const task = tasks.value.find((item) => item.id === id);
  if (
    !task ||
    task.name !== file.name ||
    task.size !== file.size ||
    task.type !== file.type ||
    metadata.get(id)?.lastModified !== file.lastModified
  )
    return false;
  await retry(id);
  return true;
}
const unfinishedCount = computed(() => countUnfinishedTasks(tasks.value));
/** 保持现有全局上传 API，业务队列由本地模拟模块唯一持有。 */
export function useLocalUpload() {
  return {
    addFile,
    cancel,
    pauseResume,
    reselectFile,
    retry,
    tasks: readonly(tasks),
    unfinishedCount,
  };
}
