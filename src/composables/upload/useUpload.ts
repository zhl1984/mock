import { computed, readonly, ref } from "vue";

import Uppy, { type Meta, type UppyFile } from "@uppy/core";
import AwsS3, { type AwsBody } from "@uppy/aws-s3";
import { message } from "ant-design-vue";

import {
  abandonDatasetUploadApi,
  abortDatasetUploadApi,
  completeDatasetUploadApi,
  deleteDatasetUploadRecordApi,
  getDatasetUploadedPartsApi,
  getDatasetUploadPartUrlsApi,
  getDatasetUploadRecordsApi,
  getDatasetUploadSessionApi,
  startDatasetImportApi,
} from "@/api/dataset";
import {
  countReadyTasks,
  countUnfinishedTasks,
  getOrphanedUploadImportIds,
  mergeUploadTasks,
  projectLocalUploadTask,
  projectServerUploadTask,
} from "@/composables/upload/task";
import { isConnectionFailure } from "@/composables/upload/network";
import {
  getJitteredDelay,
  runWithConcurrency,
} from "@/composables/upload/recovery";
import {
  buildDatasetUploadFile,
  getDatasetUploadRegistration,
  registerDatasetUploadFile,
} from "@/composables/upload/registration";
import {
  createUploadScheduler,
  resolvePartUploadConcurrency,
} from "@/composables/upload/scheduler";
import type {
  DatasetUploadRegistration,
  LocalUploadRuntime,
  UploadTask,
} from "@/composables/upload/types";
import { i18n } from "@/locales";
import { useDatasetStore } from "@/stores/dataset";

type UploadMeta = Meta & {
  datasetId: number;
  datasetName: string;
  importId: number;
};

type MultipartResumeState = Partial<UppyFile<UploadMeta, AwsBody>> & {
  s3Multipart: { key: string; uploadId: string };
};

const SESSION_POLL_DELAY = 2_000;
const FILE_UPLOAD_CONCURRENCY = 2;
const PART_UPLOAD_CONCURRENCY = 3;
const RECOVERY_PROBE_DELAYS = [3_000, 5_000, 10_000, 15_000];
const RECOVERY_CONCURRENCY = 2;
const RECOVERY_STAGGER_MAX_DELAY = 2_000;
const BACKGROUND_STALL_THRESHOLD = 30_000;
const localRuntimes = new Map<number, LocalUploadRuntime>();
const uppyByImportId = new Map<number, Uppy<UploadMeta, AwsBody>>();
const uploadScheduler = createUploadScheduler(FILE_UPLOAD_CONCURRENCY);
const localTasks = ref<UploadTask[]>([]);
const serverTasks = ref<UploadTask[]>([]);
const loadingRecords = ref(false);
const taskListOpen = ref(false);
let recoveryProbeAttempt = 0;
let recoveryProbeTimer: number | null = null;
let recoveryBatchRunning = false;
const recoveringImports = new Set<number>();
const hiddenUploadProgress = new Map<number, number>();
let hiddenAt: number | null = null;
let startupOrphansReconciled = false;

/** 读取浏览器连接提示；该值仅用于快速判断，不能证明后端一定可达。 */
function isBrowserOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

/** 生成统一的等待网络提示，避免直接断言用户设备已经断网。 */
function getConnectionInterruptedMessage(): string {
  return i18n.global.t("header.upload.error.connectionInterrupted");
}

/** 重建 Uppy 的 Multipart 会话标记，使重试先 listParts 再补传缺失分片。 */
function prepareMultipartResume(
  uppy: Uppy<UploadMeta, AwsBody>,
  runtime: LocalUploadRuntime,
): void {
  const importId = String(runtime.importId);
  const resumeState: MultipartResumeState = {
    s3Multipart: { key: importId, uploadId: importId },
  };
  uppy.setFileState(runtime.fileId, resumeState);
}

/** 从 Uppy 文件取得已注册的后端会话配置。 */
function getRegistration(
  file: Blob | UppyFile<UploadMeta, AwsBody>,
): DatasetUploadRegistration {
  const fileData = file instanceof Blob ? file : file.data;
  const registration =
    fileData instanceof Blob
      ? getDatasetUploadRegistration(fileData)
      : undefined;
  if (!registration) throw new Error("Dataset upload session is missing");
  return registration;
}

/** 更新任务阶段后立即同步只读任务摘要。 */
function updateRuntime(
  importId: number,
  patch: Partial<
    Pick<LocalUploadRuntime, "error" | "failureStage" | "statusOverride">
  >,
): void {
  const runtime = localRuntimes.get(importId);
  if (!runtime) return;
  Object.assign(runtime, patch);
  syncLocalTasks();
}

/** 将 Uppy 当前进度与业务阶段合成为本地实时任务。 */
function syncLocalTasks(): void {
  localTasks.value = [...localRuntimes.values()].map((runtime) =>
    projectLocalUploadTask(
      runtime,
      uppyByImportId.get(runtime.importId)?.getFile(runtime.fileId),
    ),
  );
}

/** 获取指定文件独立的 Uppy 实例，缺失时视为本地上传上下文已丢失。 */
function getTaskUppy(importId: number): Uppy<UploadMeta, AwsBody> {
  const uppy = uppyByImportId.get(importId);
  if (!uppy) throw new Error("Dataset upload runtime is missing");
  return uppy;
}

/** 将文件操作放入双文件队列，实际开始时再清除等待状态。 */
function scheduleFileUpload(
  importId: number,
  operation: () => Promise<unknown>,
): void {
  uploadScheduler.enqueue({
    importId,
    run: async () => {
      if (!localRuntimes.has(importId)) return;
      updateRuntime(importId, { statusOverride: undefined });
      await operation();
    },
  });
  syncLocalTasks();
}

/** 等待指定毫秒，用于后端异步合并状态轮询。 */
function wait(delay: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, delay));
}

/** 判断本地任务是否正在等待连接恢复。 */
function getWaitingNetworkRuntimes(): LocalUploadRuntime[] {
  return [...localRuntimes.values()].filter(
    (runtime) => runtime.statusOverride === "waitingNetwork",
  );
}

/** 清除下一次连接探测，网络明确离线时只等待 online 事件。 */
function clearRecoveryProbe(): void {
  if (recoveryProbeTimer === null) return;
  window.clearTimeout(recoveryProbeTimer);
  recoveryProbeTimer = null;
}

/** 为无法由 navigator.onLine 识别的连接异常安排低频会话探测。 */
function scheduleRecoveryProbe(): void {
  clearRecoveryProbe();
  if (!isBrowserOnline() || getWaitingNetworkRuntimes().length === 0) return;
  const baseDelay =
    RECOVERY_PROBE_DELAYS[
      Math.min(recoveryProbeAttempt, RECOVERY_PROBE_DELAYS.length - 1)
    ];
  recoveryProbeAttempt += 1;
  const delay = getJitteredDelay(baseDelay);
  recoveryProbeTimer = window.setTimeout(() => {
    recoveryProbeTimer = null;
    void recoverWaitingUploads();
  }, delay);
}

/** 将连接类失败转为可自动恢复状态，并保留 File 与失败阶段。 */
function markWaitingForNetwork(
  importId: number,
  failureStage: LocalUploadRuntime["failureStage"] = "upload",
): void {
  updateRuntime(importId, {
    error: getConnectionInterruptedMessage(),
    failureStage,
    statusOverride: "waitingNetwork",
  });
  scheduleRecoveryProbe();
}

/** 将确定无法恢复的会话转换为普通失败，交由用户查看或手动处理。 */
function markRecoveryFailed(importId: number, message?: string): void {
  updateRuntime(importId, {
    error: message || i18n.global.t("header.upload.error.sessionUnavailable"),
    statusOverride: "failed",
  });
}

/** complete 结果未知时轮询到完成；若回退上传态则交给 Uppy 补传缺片。 */
async function waitForUploadCompletion(importId: number): Promise<void> {
  while (true) {
    const session = await getDatasetUploadSessionApi(importId);
    if (session.status === "COMPLETED" && session.canStart) return;
    if (session.status === "UPLOADING") {
      throw new Error("Upload returned to UPLOADING; retry missing parts");
    }
    // 确定终态不能继续等待，否则界面会永久停留在合并中。
    if (["FAILED", "EXPIRED", "ABORTING", "ABORTED"].includes(session.status)) {
      throw new Error(
        session.errorMessage || `Upload stopped: ${session.status}`,
      );
    }
    await wait(SESSION_POLL_DELAY);
  }
}

/** 上传完成后刷新共享数据集集合；失败只提示列表同步异常，不回滚已完成的上传。 */
async function refreshDatasetList(): Promise<void> {
  try {
    await useDatasetStore().refresh();
  } catch {
    message.error(i18n.global.t("datasetManagement.error.description"));
  }
}

/** 合并完成后启动解析；启动失败保留完整对象，只允许单独重试 start。 */
async function startImport(importId: number): Promise<void> {
  updateRuntime(importId, {
    statusOverride: "starting",
    failureStage: undefined,
  });
  let response: Awaited<ReturnType<typeof startDatasetImportApi>>;
  try {
    response = await startDatasetImportApi(importId);
  } catch (error) {
    // 启动解析阶段同样可能遇到短暂断链，恢复后只重试 start，不能重复上传。
    if (isConnectionFailure(error, isBrowserOnline())) {
      markWaitingForNetwork(importId, "start");
    } else {
      markRecoveryFailed(
        importId,
        error instanceof Error ? error.message : undefined,
      );
    }
    throw error;
  }
  if (String(response.code) !== "0" || !response.data) {
    const error = new Error(response.message || "Dataset import start failed");
    updateRuntime(importId, {
      error: error.message,
      failureStage: "start",
      statusOverride: "failed",
    });
    throw error;
  }
  updateRuntime(importId, {
    error: undefined,
    failureStage: undefined,
    statusOverride: "ready",
  });
  // 上传完成并成功启动导入后立即同步数据集列表，避免继续展示上传中的旧状态。
  void refreshDatasetList();
  // 启动成功后重新读取服务端记录，用 COMPLETED 对应的 updatedAt 补全完成时间。
  void refreshRecords().catch(() => undefined);
}

/** 校验单个等待任务的服务端会话，并按原失败阶段自动恢复。 */
async function recoverUpload(importId: number): Promise<void> {
  const runtime = localRuntimes.get(importId);
  if (!runtime || recoveringImports.has(importId)) return;
  recoveringImports.add(importId);
  const failureStage = runtime.failureStage ?? "upload";
  updateRuntime(importId, {
    error: undefined,
    statusOverride: "recovering",
  });

  try {
    const session = await getDatasetUploadSessionApi(importId);
    // 后端终态不能通过重复探测恢复，必须停止自动重试并展示真实原因。
    if (["FAILED", "EXPIRED", "ABORTING", "ABORTED"].includes(session.status)) {
      markRecoveryFailed(importId, session.errorMessage ?? undefined);
      return;
    }
    if (failureStage === "start") {
      await startImport(importId);
      return;
    }
    if (session.status === "COMPLETED") {
      // canStart=false 通常表示解析已经由其他请求启动，上传侧无需再次提交。
      if (session.canStart) {
        await startImport(importId);
      } else {
        updateRuntime(importId, {
          error: undefined,
          failureStage: undefined,
          statusOverride: "ready",
        });
      }
      return;
    }
    if (session.status === "COMPLETING") {
      await waitForUploadCompletion(importId);
      await startImport(importId);
      return;
    }
    if (
      session.status !== "UPLOADING" ||
      (!session.canUpload && !session.canResume)
    ) {
      markRecoveryFailed(importId, session.errorMessage ?? undefined);
      return;
    }

    const uppy = getTaskUppy(importId);
    const file = uppy.getFile(runtime.fileId);
    updateRuntime(importId, {
      error: undefined,
      failureStage: undefined,
      statusOverride: undefined,
    });
    // 已报错任务重建上传轮次；仍挂起的请求通过暂停/继续强制查询服务端已确认分片。
    if (file.error) {
      prepareMultipartResume(uppy, runtime);
      // 上传过程可能持续很久，启动后即释放恢复槽；最终结果仍由 Uppy 事件统一处理。
      scheduleFileUpload(importId, () => uppy.retryUpload(runtime.fileId));
    } else if (!file.isPaused && !file.progress.uploadComplete) {
      uppy.pauseResume(runtime.fileId);
      uppy.pauseResume(runtime.fileId);
    }
  } catch (error) {
    if (isConnectionFailure(error, isBrowserOnline())) {
      markWaitingForNetwork(importId, failureStage);
    } else {
      markRecoveryFailed(
        importId,
        error instanceof Error ? error.message : undefined,
      );
    }
  } finally {
    recoveringImports.delete(importId);
  }
}

/** 网络恢复或探测到服务可达时，并行恢复所有等待中的本地任务。 */
async function recoverWaitingUploads(): Promise<void> {
  if (!isBrowserOnline() || recoveryBatchRunning) return;
  clearRecoveryProbe();
  const waitingRuntimes = getWaitingNetworkRuntimes();
  if (waitingRuntimes.length === 0) return;
  recoveryBatchRunning = true;
  try {
    await runWithConcurrency(
      waitingRuntimes,
      RECOVERY_CONCURRENCY,
      async (runtime) => {
        const staggerDelay = Math.round(
          Math.random() * RECOVERY_STAGGER_MAX_DELAY,
        );
        if (staggerDelay > 0) await wait(staggerDelay);
        // 等待期间任务可能已被取消或手动处理，恢复前必须重新确认状态。
        if (runtime.statusOverride !== "waitingNetwork") return;
        await recoverUpload(runtime.importId);
      },
    );
  } finally {
    recoveryBatchRunning = false;
    if (getWaitingNetworkRuntimes().length > 0) scheduleRecoveryProbe();
    else recoveryProbeAttempt = 0;
  }
}

/** 浏览器明确离线时，仅标记正在传输的任务，保留用户主动暂停状态。 */
function handleOffline(): void {
  clearRecoveryProbe();
  localRuntimes.forEach((runtime) => {
    if (!uploadScheduler.activeIds.has(runtime.importId)) return;
    const file = uppyByImportId.get(runtime.importId)?.getFile(runtime.fileId);
    if (!file || file.isPaused || file.progress.uploadComplete) return;
    if (["ready", "cancelled"].includes(runtime.statusOverride ?? "")) return;
    markWaitingForNetwork(runtime.importId, runtime.failureStage ?? "upload");
  });
}

/** 浏览器恢复在线后立即校验会话；校验失败仍由低频探测接管。 */
function handleBackOnline(): void {
  recoveryProbeAttempt = 0;
  void recoverWaitingUploads();
}

/** 上传长时间没有进度时进入会话探测，覆盖系统休眠后请求永久挂起的情况。 */
function handleUploadStalled(files: UppyFile<UploadMeta, AwsBody>[]): void {
  files.forEach((file) => {
    const importId = Number(file.meta.importId);
    if (!uploadScheduler.activeIds.has(importId) || file.isPaused) return;
    markWaitingForNetwork(importId);
  });
}

/** 记录页面进入后台时的上传进度，用于恢复可见后识别没有增长的任务。 */
function handleVisibilityChange(): void {
  if (document.visibilityState === "hidden") {
    hiddenAt = Date.now();
    hiddenUploadProgress.clear();
    localRuntimes.forEach((runtime) => {
      const file = uppyByImportId
        .get(runtime.importId)
        ?.getFile(runtime.fileId);
      if (file && !file.isPaused && !file.progress.uploadComplete) {
        hiddenUploadProgress.set(
          runtime.importId,
          file.progress.bytesUploaded ?? 0,
        );
      }
    });
    return;
  }

  const hiddenDuration = hiddenAt == null ? 0 : Date.now() - hiddenAt;
  hiddenAt = null;
  if (hiddenDuration < BACKGROUND_STALL_THRESHOLD || !isBrowserOnline()) {
    hiddenUploadProgress.clear();
    return;
  }
  localRuntimes.forEach((runtime) => {
    const previousBytes = hiddenUploadProgress.get(runtime.importId);
    const file = uppyByImportId.get(runtime.importId)?.getFile(runtime.fileId);
    if (
      previousBytes == null ||
      !file ||
      file.isPaused ||
      file.progress.uploadComplete ||
      (file.progress.bytesUploaded ?? 0) > previousBytes
    )
      return;
    markWaitingForNetwork(runtime.importId, runtime.failureStage ?? "upload");
  });
  hiddenUploadProgress.clear();
  void recoverWaitingUploads();
}

/** 为单个文件创建独立 Uppy，使分片并发不会挤占其他文件的队列。 */
function createTaskUppy(
  registration: DatasetUploadRegistration,
): Uppy<UploadMeta, AwsBody> {
  const uppy = new Uppy<UploadMeta, AwsBody>({ autoProceed: false });
  const partConcurrency = resolvePartUploadConcurrency(
    registration.session.concurrency,
    PART_UPLOAD_CONCURRENCY,
  );
  uppy.use(AwsS3, {
    shouldUseMultipart: true,
    limit: partConcurrency,
    retryDelays: [1_000, 3_000, 5_000].map((delay) => getJitteredDelay(delay)),
    getChunkSize: (file) => getRegistration(file).session.partSizeBytes,
    createMultipartUpload: (file) => {
      const { importId } = getRegistration(file);
      return { uploadId: String(importId), key: String(importId) };
    },
    signPart: async (file, { partNumber }) => {
      const { importId } = getRegistration(file);
      const part = (
        await getDatasetUploadPartUrlsApi(importId, [partNumber])
      )[0];
      if (!part) throw new Error(`Missing signed URL for part ${partNumber}`);
      return {
        method: "PUT",
        url: part.url,
        headers: part.headers,
        expires: part.expiresInSeconds,
      };
    },
    listParts: async (file) => {
      const { importId } = getRegistration(file);
      return (await getDatasetUploadedPartsApi(importId)).map((part) => ({
        PartNumber: part.partNumber,
        Size: part.sizeBytes,
        ETag: part.etag,
      }));
    },
    completeMultipartUpload: async (file, { parts }) => {
      const { importId } = getRegistration(file);
      updateRuntime(importId, { statusOverride: "completing" });
      const completedParts = parts
        .flatMap((part) =>
          part.PartNumber != null && part.ETag
            ? [
                {
                  partNumber: part.PartNumber,
                  etag: part.ETag.replace(/^"|"$/g, ""),
                },
              ]
            : [],
        )
        .sort((left, right) => left.partNumber - right.partNumber);
      const result = await completeDatasetUploadApi(importId, completedParts);
      if (result.status === "COMPLETING") {
        await waitForUploadCompletion(importId);
      }
      await startImport(importId);
      return {
        location: `dataset-import:${importId}`,
        key: String(importId),
        bucket: "",
      } as AwsBody;
    },
    // Uppy 也会在可重试错误后调用此回调；后端 abort 只能由明确取消操作触发。
    abortMultipartUpload: async () => undefined,
  });
  uppy.on("state-update", syncLocalTasks);
  uppy.on("is-offline", handleOffline);
  uppy.on("back-online", handleBackOnline);
  uppy.on("upload-stalled", (_error, files) => handleUploadStalled(files));
  uppy.on("upload-error", (file, error) => {
    if (!file) return;
    const importId = Number(file.meta.importId);
    const runtime = localRuntimes.get(importId);
    if (runtime?.failureStage === "start") return;
    // Uppy 已完成分片级重试；连接类失败转为等待恢复，其余错误正常失败。
    if (isConnectionFailure(error, isBrowserOnline())) {
      markWaitingForNetwork(importId);
      return;
    }
    updateRuntime(importId, {
      error: error.message,
      failureStage: "upload",
      statusOverride: "failed",
    });
  });
  return uppy;
}

/** 注册已创建的 Multipart 会话并立即开始上传文件。 */
function addDatasetUpload(registration: DatasetUploadRegistration): string {
  const uppy = createTaskUppy(registration);
  const uploadFile = buildDatasetUploadFile(registration);
  registerDatasetUploadFile(uploadFile.data, registration);
  const fileId = uppy.addFile(uploadFile);
  uppyByImportId.set(registration.importId, uppy);
  localRuntimes.set(registration.importId, {
    ...registration,
    fileId,
    submittedAt: new Date().toISOString(),
  });
  scheduleFileUpload(registration.importId, () => uppy.upload());
  return fileId;
}

/** 暂停或继续当前页面仍持有 File 的任务。 */
function pauseResume(importId: number): void {
  const runtime = localRuntimes.get(importId);
  if (!runtime) return;
  runtime.statusOverride = undefined;
  getTaskUppy(importId).pauseResume(runtime.fileId);
  syncLocalTasks();
}

/** 根据失败阶段重试上传或只重试 start，避免重复消耗上传带宽。 */
async function retry(importId: number): Promise<void> {
  const runtime = localRuntimes.get(importId);
  if (!runtime) return;
  if (runtime.failureStage === "start") {
    await startImport(importId);
    return;
  }
  updateRuntime(importId, {
    error: undefined,
    failureStage: undefined,
    statusOverride: undefined,
  });
  const uppy = getTaskUppy(importId);
  prepareMultipartResume(uppy, runtime);
  updateRuntime(importId, { statusOverride: "queued" });
  scheduleFileUpload(importId, () => uppy.retryUpload(runtime.fileId));
}

/** 清理本地文件实例和等待队列，服务端历史由调用方按需刷新。 */
function removeLocalUpload(
  importId: number,
  runtime: LocalUploadRuntime,
): void {
  uploadScheduler.removePending(importId);
  const uppy = uppyByImportId.get(importId);
  if (uppy?.getFile(runtime.fileId)) uppy.removeFile(runtime.fileId);
  uppy?.destroy();
  uppyByImportId.delete(importId);
  localRuntimes.delete(importId);
}

/** 用户明确取消时先暂停本地请求，再调用 abort 并移除 Uppy 文件。 */
async function cancel(importId: number): Promise<void> {
  const runtime = localRuntimes.get(importId);
  const wasPending = uploadScheduler.removePending(importId);
  const uppy = runtime ? getTaskUppy(importId) : undefined;
  // 已暂停任务不能再次调用 pauseResume，否则会在取消请求前意外恢复上传。
  if (
    runtime &&
    uppy &&
    !wasPending &&
    !uppy.getFile(runtime.fileId).isPaused
  ) {
    uppy.pauseResume(runtime.fileId);
  }
  try {
    await abortDatasetUploadApi(importId);
  } catch (error) {
    // 等待任务取消失败时恢复排队，避免本地文件永久失去调度机会。
    if (wasPending && uppy) {
      scheduleFileUpload(importId, () => uppy.upload());
    }
    throw error;
  }
  if (runtime) {
    removeLocalUpload(importId, runtime);
  }
  await refreshRecords();
  syncLocalTasks();
}

/** 隐藏终态上传记录，并同步清除同一任务的本地完成快照。 */
async function deleteRecord(importId: number): Promise<void> {
  await deleteDatasetUploadRecordApi(importId);
  const runtime = localRuntimes.get(importId);
  if (runtime) {
    removeLocalUpload(importId, runtime);
  }
  serverTasks.value = serverTasks.value.filter(
    (task) => task.importId !== importId,
  );
  syncLocalTasks();
}

/** 从服务端刷新上传历史；单次失败不清空当前可见记录。 */
async function refreshRecords(): Promise<void> {
  loadingRecords.value = true;
  try {
    let records = await getDatasetUploadRecordsApi();
    // 首次加载时清理页面重启遗留的服务端上传态；当前页面正在上传的任务必须保留。
    if (!startupOrphansReconciled) {
      startupOrphansReconciled = true;
      const orphanedImportIds = getOrphanedUploadImportIds(
        records,
        new Set(localRuntimes.keys()),
      );
      if (orphanedImportIds.length > 0) {
        const failedOrphanIds: number[] = [];
        let abandonedAny = false;
        await runWithConcurrency(
          orphanedImportIds,
          RECOVERY_CONCURRENCY,
          async (importId) => {
            try {
              await abandonDatasetUploadApi(importId);
              abandonedAny = true;
            } catch {
              // 保留失败 ID，使后续刷新再次尝试；当前已取得的记录仍可正常展示。
              failedOrphanIds.push(importId);
            }
          },
        );
        if (abandonedAny) records = await getDatasetUploadRecordsApi();
        if (failedOrphanIds.length > 0) startupOrphansReconciled = false;
      }
    }
    serverTasks.value = records.map(projectServerUploadTask);
  } finally {
    loadingRecords.value = false;
  }
}

const tasks = computed(() =>
  mergeUploadTasks(serverTasks.value, localTasks.value),
);
const unfinishedCount = computed(() => countUnfinishedTasks(tasks.value));
const readyCount = computed(() => countReadyTasks(tasks.value));

/** 打开全局上传任务面板，供 Header 与业务列表复用同一入口。 */
function openTaskList(): void {
  taskListOpen.value = true;
}

/** 同步任务面板开关，承接抽屉关闭事件。 */
function setTaskListOpen(open: boolean): void {
  taskListOpen.value = open;
}

/** 有活动任务时触发浏览器原生离开确认。 */
function handleBeforeUnload(event: BeforeUnloadEvent): void {
  if (unfinishedCount.value === 0) return;
  event.preventDefault();
  event.returnValue = "";
}

/** 页面真正隐藏时尽力通知后端上下文已经丢失，不把通知结果伪装为成功。 */
function handlePageHide(): void {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "";
  localTasks.value
    .filter((task) =>
      [
        "queued",
        "uploading",
        "waitingNetwork",
        "recovering",
        "paused",
        "failed",
      ].includes(task.status),
    )
    .forEach((task) => {
      void fetch(`${baseUrl}/dataset-imports/${task.importId}/upload/abandon`, {
        method: "POST",
        credentials: "include",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "CLIENT_UPLOAD_CONTEXT_LOST" }),
      });
    });
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", handleBeforeUnload);
  window.addEventListener("pagehide", handlePageHide);
  document.addEventListener("visibilitychange", handleVisibilityChange);
}

/** 获取全局 Multipart 上传队列、服务端历史及受控操作。 */
export function useUpload() {
  return {
    addDatasetUpload,
    cancel,
    deleteRecord,
    loadingRecords: readonly(loadingRecords),
    openTaskList,
    pauseResume,
    readyCount,
    refreshRecords,
    retry,
    setTaskListOpen,
    taskListOpen: readonly(taskListOpen),
    tasks,
    unfinishedCount,
  };
}
