import type { UploadTaskItem } from "@/stores/upload-task-mock";
import { readMockStorage, writeMockStorage } from "@/api/mock-storage";

const STORAGE_KEY = "upload-task-mock";

/** 校验任务字段和状态，避免损坏任务进入列表与排序。 */
function isTasks(value: unknown): value is UploadTaskItem[] {
  return (
    Array.isArray(value) &&
    value.every((task: unknown) => {
      if (typeof task !== "object" || task === null) return false;
      const item = task as Record<string, unknown>;
      return (
        ["key", "datasetName", "fileName", "createdAt", "updatedAt"].every(
          (key) => typeof item[key] === "string",
        ) &&
        typeof item.progress === "number" &&
        [
          "pending",
          "uploading",
          "completed",
          "upload_failed",
          "cancelled",
        ].includes(String(item.status)) &&
        ["waiting", "uploading", "done", "cancelled"].includes(
          String(item.stage),
        ) &&
        (item.errorMessage === undefined ||
          typeof item.errorMessage === "string")
      );
    })
  );
}

/** 读取 mock 上传元数据，空集合保留；不保存真实上传文件。 */
export async function readUploadTaskMock(): Promise<UploadTaskItem[] | null> {
  return readMockStorage(STORAGE_KEY, isTasks);
}

/** 保存取消或删除后的完整列表，异常交由操作入口反馈。 */
export async function saveUploadTaskMock(
  tasks: UploadTaskItem[],
): Promise<void> {
  await writeMockStorage(STORAGE_KEY, tasks);
}
