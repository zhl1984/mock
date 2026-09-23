import type { UppyFile } from "@uppy/core";

import type { DatasetUploadRecord } from "@/api/dataset";
import type {
  LocalUploadRuntime,
  UploadTask,
  UploadTaskStatus,
} from "@/composables/upload/types";

const ATTENTION_STATUSES: UploadTaskStatus[] = [
  "queued",
  "uploading",
  "waitingNetwork",
  "recovering",
  "paused",
  "completing",
  "starting",
];

/** 将 Uppy 文件状态转换为当前页面内任务状态。 */
function getLocalStatus(
  runtime: LocalUploadRuntime,
  file: UppyFile | undefined,
): UploadTaskStatus {
  if (runtime.statusOverride) return runtime.statusOverride;
  if (file?.error) return "failed";
  if (file?.isPaused) return "paused";
  if (file?.progress.uploadComplete) return "ready";
  if (file?.progress.uploadStarted != null) return "uploading";
  return "queued";
}

/** 将内存中的实时上传任务投影为 UI 稳定模型。 */
export function projectLocalUploadTask(
  runtime: LocalUploadRuntime,
  file: UppyFile | undefined,
): UploadTask {
  const bytesTotal = file?.progress.bytesTotal ?? runtime.file.size;
  const bytesUploaded = file?.progress.bytesUploaded || 0;
  const percent =
    bytesTotal > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((bytesUploaded / bytesTotal) * 100)),
        )
      : 0;
  const status = getLocalStatus(runtime, file);
  return {
    bytesTotal,
    bytesUploaded,
    canCancel: [
      "queued",
      "uploading",
      "waitingNetwork",
      "recovering",
      "paused",
      "failed",
    ].includes(status),
    // 本地失败仍持有 File，应保留重试/取消入口；删除仅适用于稳定终态。
    canDelete: ["ready", "cancelled"].includes(status),
    datasetId: runtime.datasetId,
    datasetName: runtime.datasetName,
    error: runtime.error ?? file?.error ?? undefined,
    fileName: runtime.file.name,
    id: String(runtime.importId),
    importId: runtime.importId,
    percent,
    progressAvailable: true,
    status,
    submittedAt: runtime.submittedAt,
  };
}

/** 按上传和导入状态将服务端记录归并为任务列表状态。 */
export function getServerUploadTaskStatus(
  record: DatasetUploadRecord,
): UploadTaskStatus {
  if (record.importStatus === "CANCELLED") return "cancelled";
  if (record.importStatus === "RUNNING" || record.importStatus === "SUCCESS")
    return "ready";
  if (record.uploadStatus === "ABORTING" || record.uploadStatus === "ABORTED")
    return "cancelled";
  if (record.uploadStatus === "FAILED" || record.uploadStatus === "EXPIRED")
    return "failed";
  if (record.uploadStatus === "COMPLETING") return "completing";
  if (record.uploadStatus === "COMPLETED") return "ready";
  if (record.uploadStatus === "UPLOADING") return "uploading";
  return "queued";
}

/** 将服务端上传历史转换为任务卡片模型，未知进度保持 null。 */
export function projectServerUploadTask(
  record: DatasetUploadRecord,
): UploadTask {
  return {
    bytesTotal: record.sizeBytes,
    bytesUploaded: record.uploadedBytes ?? 0,
    canCancel: record.canCancel,
    canDelete: record.canDelete,
    datasetId: record.datasetId,
    datasetName: record.datasetName,
    error: record.errorMessage ?? undefined,
    fileName: record.fileName,
    id: String(record.importId),
    importId: record.importId,
    percent: record.progressAvailable ? record.progressPercent : null,
    progressAvailable: record.progressAvailable,
    status: getServerUploadTaskStatus(record),
    submittedAt: record.submittedAt,
    finishedAt:
      record.uploadStatus === "COMPLETED" ? record.updatedAt : undefined,
  };
}

/** 找出页面重启后失去本地 File、但服务端仍误认为上传中的孤儿任务。 */
export function getOrphanedUploadImportIds(
  records: readonly DatasetUploadRecord[],
  localImportIds: ReadonlySet<number>,
): number[] {
  return records
    .filter(
      (record) =>
        record.uploadStatus === "UPLOADING" &&
        !localImportIds.has(record.importId),
    )
    .map((record) => record.importId);
}

/** 以本地实时任务覆盖服务端快照，但保留服务端确认的上传完成时间。 */
export function mergeUploadTasks(
  serverTasks: readonly UploadTask[],
  localTasks: readonly UploadTask[],
): UploadTask[] {
  const taskMap = new Map(serverTasks.map((task) => [task.importId, task]));
  localTasks.forEach((task) => {
    const serverTask = taskMap.get(task.importId);
    taskMap.set(task.importId, {
      ...task,
      // finishedAt 仅在服务端 uploadStatus=COMPLETED 时生成，因此以服务端时间为准。
      finishedAt: serverTask?.finishedAt ?? task.finishedAt,
    });
  });
  return [...taskMap.values()].sort((left, right) =>
    right.submittedAt.localeCompare(left.submittedAt),
  );
}

/** 统计需要用户关注但尚未进入稳定终态的任务。 */
export function countUnfinishedTasks(tasks: readonly UploadTask[]): number {
  return tasks.filter(
    (task) =>
      ATTENTION_STATUSES.includes(task.status) ||
      // 本地失败任务仍持有 File 且允许取消；服务端终态失败不能继续，不阻止离开。
      (task.status === "failed" && task.canCancel),
  ).length;
}

/** 导航栏徽标仅统计已经完成上传、可进入后续处理的任务。 */
export function countReadyTasks(tasks: readonly UploadTask[]): number {
  return tasks.filter((task) => task.status === "ready").length;
}
