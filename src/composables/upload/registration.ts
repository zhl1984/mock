import type { DatasetUploadRegistration } from "@/composables/upload/types";

type UploadRegistrationIdentity = Pick<
  DatasetUploadRegistration,
  "datasetId" | "datasetName" | "file" | "importId"
>;
const registrationsByFile = new WeakMap<Blob, DatasetUploadRegistration>();

/** 构建 Uppy 文件描述；使用导入 ID 允许同一物理文件参与多个独立任务。 */
export function buildDatasetUploadFile(
  registration: UploadRegistrationIdentity,
) {
  // 为每个导入任务创建独立 Blob 身份；底层仍引用原文件数据，不重复读取大文件。
  const uploadFile = new File([registration.file], registration.file.name, {
    lastModified: registration.file.lastModified,
    type: registration.file.type,
  });
  return {
    data: uploadFile,
    meta: {
      datasetId: registration.datasetId,
      datasetName: registration.datasetName,
      importId: registration.importId,
      // Uppy 5 仅用本地文件属性与 relativePath 生成 ID，自定义 id 会被忽略。
      relativePath: `dataset-import-${registration.importId}`,
    },
    name: registration.file.name,
    size: registration.file.size,
    type: registration.file.type,
  };
}

/** 绑定 Uppy 实际持有的 Blob 与后端会话，供分片大小和签名回调读取。 */
export function registerDatasetUploadFile(
  file: Blob,
  registration: DatasetUploadRegistration,
): void {
  registrationsByFile.set(file, registration);
}

/** 从 Uppy 回调传入的 Blob 恢复对应导入会话。 */
export function getDatasetUploadRegistration(
  file: Blob,
): DatasetUploadRegistration | undefined {
  return registrationsByFile.get(file);
}
