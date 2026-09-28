import type { CreateDatasetImportInput } from "@/api/dataset";
import { v4 as uuidv4 } from "uuid";

export type CreateDatasetFormValues = {
  name: string;
  description: string;
  dataType?: string;
  dataFormat?: string;
};

export type DatasetFormatSelectOption = { label: string; value: string };

export const DATASET_ARCHIVE_EXTENSIONS = [
  "zip",
  "rar",
  "7z",
  "tar.gz",
] as const;
export const DATASET_MAX_FILE_SIZE_BYTES = 5 * 1024 ** 3;
const DATASET_NAME_PATTERN = /^[\u3400-\u9fffA-Za-z0-9 （）【】《》·，_()-]+$/u;

export type DatasetNameValidationError =
  | "characters"
  | "length"
  | "numeric"
  | "required"
  | "surroundingWhitespace";

/** 校验数据集名称的长度、字符范围、首尾空格和纯数字限制。 */
export function validateDatasetName(
  name: string,
): DatasetNameValidationError | undefined {
  if (name.trim().length === 0) return "required";
  if (name.length > 50) return "length";
  if (!DATASET_NAME_PATTERN.test(name)) return "characters";
  if (name !== name.trim()) return "surroundingWhitespace";
  if (/^\d+$/.test(name)) return "numeric";
  return undefined;
}

/** 获取所选数据类型的默认导入格式，无可用格式时返回空值。 */
export function getDefaultDatasetFormat(
  options: readonly DatasetFormatSelectOption[],
): string | undefined {
  return options[0]?.value;
}

/** 判断完整文件名后缀是否满足限制，优先支持 `.tar.gz` 等多段后缀。 */
export function isDatasetFileExtensionAllowed(
  fileName: string,
  fileExtensions: readonly string[],
): boolean {
  if (fileExtensions.length === 0) return true;
  const normalizedFileName = fileName.toLocaleLowerCase();
  return fileExtensions.some((allowed) => {
    const normalized = allowed.replace(/^\./, "").toLocaleLowerCase();
    return normalizedFileName.endsWith(`.${normalized}`);
  });
}

/** 将后端格式限制收窄到产品明确支持的四种压缩包格式。 */
export function getAllowedDatasetFileExtensions(
  backendExtensions: readonly string[],
): string[] {
  const normalizedBackend = backendExtensions.map((extension) =>
    extension.replace(/^\./, "").toLocaleLowerCase(),
  );
  // 后端未返回限制时仍使用产品范围，不能退化为允许任意文件。
  if (normalizedBackend.length === 0) return [...DATASET_ARCHIVE_EXTENSIONS];
  return DATASET_ARCHIVE_EXTENSIONS.filter((extension) =>
    normalizedBackend.includes(extension),
  );
}

/** 判断压缩包是否未超过产品约定的 5 GiB 上限。 */
export function isDatasetFileSizeAllowed(sizeBytes: number): boolean {
  return sizeBytes > 0 && sizeBytes <= DATASET_MAX_FILE_SIZE_BYTES;
}

/** 生成符合后端约束的 UUID v4 幂等 ID。 */
export function createClientRequestId(): string {
  return uuidv4();
}

/** 将表单、文件指纹和幂等 ID转换为 Multipart 创建请求。 */
export function buildDatasetImportInput(
  values: CreateDatasetFormValues & { dataType: string; dataFormat: string },
  file: File,
  clientRequestId: string,
  sha256: string,
): CreateDatasetImportInput {
  return {
    datasetName: values.name.trim(),
    description: values.description.trim() || null,
    dataType: values.dataType,
    dataFormat: values.dataFormat,
    uploadMode: "MULTIPART",
    clientRequestId,
    source: {
      fileName: file.name,
      sizeBytes: file.size,
      sha256: sha256.toLowerCase(),
    },
  };
}

/** 生成当前页面内校验缓存键，表单或 File 变化后必须重新计算。 */
export function buildDatasetPreparationKey(
  values: CreateDatasetFormValues & { dataType: string; dataFormat: string },
  file: File,
): string {
  return JSON.stringify({
    datasetName: values.name.trim(),
    description: values.description.trim() || null,
    dataType: values.dataType,
    dataFormat: values.dataFormat,
    fileName: file.name,
    sizeBytes: file.size,
    lastModified: file.lastModified,
    type: file.type,
  });
}
