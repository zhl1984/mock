import { ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  createDatasetImportApi,
  getDatasetUploadSessionApi,
  type DatasetUploadSessionSummary,
} from "@/api/dataset";
import { hashFile } from "@/composables/upload/file-hash";
import { useUpload } from "@/composables/upload";
import {
  buildDatasetImportInput,
  buildDatasetObjectImportInput,
  buildDatasetPreparationKey,
  createClientRequestId,
  type DatasetBrowserUploadStatus,
  type DatasetImportValues,
} from "./create-dataset";

type PendingPreparation = {
  clientRequestId: string;
  key: string;
  sha256: string;
};

/** 负责两个导入来源的提交、幂等重试和浏览器上传准备进度。 */
export function useDatasetImport() {
  const { t } = useI18n();
  const { addDatasetUpload } = useUpload();
  const uploadBytes = ref(0);
  const uploadPercent = ref(0);
  const uploadStatus = ref<DatasetBrowserUploadStatus>("idle");
  const pendingPreparation = ref<PendingPreparation>();
  let pendingObjectRequest:
    | { key: string; clientRequestId: string }
    | undefined;

  /** 丢弃本表单的准备缓存和进度，已注册的上传任务继续由全局管理器执行。 */
  function resetImport(): void {
    pendingPreparation.value = undefined;
    pendingObjectRequest = undefined;
    uploadBytes.value = 0;
    uploadPercent.value = 0;
    uploadStatus.value = "idle";
  }

  /** INITIALIZING 会话轮询到可上传状态，异常终态立即停止等待。 */
  async function resolveUploadSession(
    importId: number,
    initialSession: DatasetUploadSessionSummary,
  ): Promise<DatasetUploadSessionSummary> {
    let session = initialSession;
    while (session.status === "INITIALIZING") {
      await new Promise((resolve) => window.setTimeout(resolve, 2_000));
      session = await getDatasetUploadSessionApi(importId);
    }
    // 创建流程只允许把可上传会话交给 Uppy，其他状态需要用户重新处理。
    if (session.status !== "UPLOADING") {
      throw new Error(t("datasetManagement.create.feedback.error"));
    }
    return session;
  }

  /** 计算文件指纹、创建 Multipart 会话并注册全局上传任务。 */
  async function submitBrowserImport(
    values: DatasetImportValues,
    file: File,
  ): Promise<void> {
    const preparationKey = buildDatasetPreparationKey(values, file);
    let preparation = pendingPreparation.value;

    // 同一页面内表单和 File 未变化时复用 SHA-256 与 clientRequestId。
    if (!preparation || preparation.key !== preparationKey) {
      const clientRequestId = createClientRequestId();
      uploadStatus.value = "hashing";
      const sha256 = await hashFile(clientRequestId, file, (progress) => {
        uploadBytes.value = progress.loaded;
        uploadPercent.value = progress.percent;
      });
      preparation = { clientRequestId, key: preparationKey, sha256 };
      pendingPreparation.value = preparation;
    }

    uploadStatus.value = "creating";
    const response = await createDatasetImportApi(
      buildDatasetImportInput(
        values,
        file,
        preparation.clientRequestId,
        preparation.sha256,
      ),
    );
    if (String(response.code) !== "0")
      throw new Error(
        response.message || t("datasetManagement.create.feedback.error"),
      );
    if (!response.data?.uploadSession || response.data.importId == null)
      throw new Error(t("datasetManagement.create.feedback.error"));
    const session = await resolveUploadSession(
      response.data.importId,
      response.data.uploadSession,
    );
    addDatasetUpload({
      datasetId: response.data.datasetId,
      datasetName: values.name.trim(),
      file,
      importId: response.data.importId,
      session,
    });
  }

  /** 提交对象路径。同一组参数在创建请求失败后重试时复用幂等 ID。 */
  async function submitObjectImport(
    values: DatasetImportValues,
    path: string,
  ): Promise<void> {
    const input = buildDatasetObjectImportInput(
      values,
      path,
      pendingObjectRequest?.clientRequestId ?? createClientRequestId(),
    );
    const key = JSON.stringify({ ...input, clientRequestId: undefined });
    // 路径、场景和表单值共同决定请求身份，变更后重新生成 ID。
    if (pendingObjectRequest && pendingObjectRequest.key !== key) {
      input.clientRequestId = createClientRequestId();
    }
    pendingObjectRequest = { key, clientRequestId: input.clientRequestId };
    const response = await createDatasetImportApi(input);
    if (String(response.code) !== "0") {
      throw new Error(
        response.message || t("datasetManagement.create.feedback.error"),
      );
    }
    // 对象导入由服务端直接排队，成功不依赖上传会话或上传地址。
    if (
      response.data?.importMethod !== "OBJECT_STORAGE" ||
      !Number.isSafeInteger(response.data.importId)
    ) {
      throw new Error(t("datasetManagement.create.feedback.error"));
    }
  }

  return {
    uploadBytes,
    uploadPercent,
    uploadStatus,
    resetImport,
    submitBrowserImport,
    submitObjectImport,
  };
}
