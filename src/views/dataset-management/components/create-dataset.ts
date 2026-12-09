import type {
  BrowserDatasetImportInput,
  DatasetTypeOption,
  ObjectStorageDatasetImportInput,
} from "@/api/dataset";
import { v4 as uuidv4 } from "uuid";

export type CreateDatasetFormValues = {
  name: string;
  description: string;
  sceneIds: number[];
  dataType?: string;
  dataFormat?: string;
  autoGenerateVectors: boolean;
  autoMultimodalLabeling: boolean;
  promptTemplateId?: number;
  typeConfig?: { frameIntervalSeconds: number };
};

export type DatasetFormatSelectOption = { label: string; value: string };

const DATASET_TYPE_CHOICES = [
  { key: "medicalImaging", code: "DICOM", formats: ["DICOM"] },
  {
    key: "autonomousDriving",
    code: "POINT_CLOUD",
    formats: ["NUSCENES", "KITTI"],
  },
  { key: "image2D", code: "IMAGE_2D", formats: ["COCO", "PASCAL_VOC", "YOLO"] },
  { key: "video", code: "VIDEO", formats: ["MP4"] },
] as const;

/** 用设计稿规定的四个展示项匹配真实接口选项，避免将展示名称作为提交编码。 */
export function getDatasetTypeOptions(
  types: readonly DatasetTypeOption[],
  translate: (key: string) => string,
) {
  return DATASET_TYPE_CHOICES.map(({ key, code, formats }) => {
    const label = translate(`datasetManagement.create.types.${key}`);
    const type =
      types.find((item) => item.code === code) ??
      types.find(
        (item) =>
          item.name.replace(/\s/g, "").toLowerCase() === label.toLowerCase(),
      ) ??
      types.find((item) =>
        item.formats?.some((format) =>
          formats.some((expected) => expected === format.code.toUpperCase()),
        ),
      );
    // 接口未提供可提交的编码时保留设计项，但禁止选中。
    return {
      key,
      label,
      value: type?.code ?? `unavailable:${key}`,
      disabled: !type,
    };
  });
}

/** 生成列表与筛选共用的类型展示映射，确保名称与创建表单一致。 */
export function getDatasetTypeLabelMap(
  types: readonly DatasetTypeOption[],
  translate: (key: string) => string,
): ReadonlyMap<string, string> {
  return new Map(
    getDatasetTypeOptions(types, translate)
      .filter(({ disabled }) => !disabled)
      .map(({ label, value }) => [value, label]),
  );
}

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

/** 仅有一个格式时自动填入；多个格式留给用户选择。 */
export function getDefaultDatasetFormat(
  options: readonly DatasetFormatSelectOption[],
): string | undefined {
  return options.length === 1 ? options[0]?.value : undefined;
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

/** 将商户对象路径规范化为 datasets/ 内的相对压缩包路径。 */
export function normalizeDatasetObjectPath(value: string): string | undefined {
  const path = value.trim().replace(/^\//, "");
  const segments = path.split("/");
  // 只接受明确的相对文件路径，不将 URL 或编码文字解释成路径。
  if (
    segments[0] !== "datasets" ||
    segments.length < 2 ||
    /[\\\p{Cc}]/u.test(path) ||
    segments.some((segment) => !segment || segment === "." || segment === "..")
  )
    return undefined;
  return path;
}

export type DatasetImportValues = CreateDatasetFormValues & {
  dataType: string;
  dataFormat: string;
};
export type DatasetBrowserUploadStatus =
  | "creating"
  | "error"
  | "hashing"
  | "idle";

/** 两种来源共用字段规范化；场景选择顺序不改变导入请求身份。 */
function buildDatasetImportFields(values: DatasetImportValues) {
  return {
    datasetName: values.name.trim(),
    description: values.description.trim() || null,
    dataType: values.dataType,
    dataFormat: values.dataFormat,
    sceneIds: [...new Set(values.sceneIds)].sort((left, right) => left - right),
    autoGenerateVectors: values.autoGenerateVectors,
    autoMultimodalLabeling: values.autoMultimodalLabeling,
    // 隐藏的模板选择不参与导入或重试的请求身份。
    ...(values.autoMultimodalLabeling && values.promptTemplateId != null
      ? { promptTemplateId: values.promptTemplateId }
      : {}),
    ...(values.typeConfig ? { typeConfig: values.typeConfig } : {}),
  };
}

/** 将表单、文件指纹和幂等 ID转换为 Multipart 创建请求。 */
export function buildDatasetImportInput(
  values: DatasetImportValues,
  file: File,
  clientRequestId: string,
  sha256: string,
): BrowserDatasetImportInput {
  return {
    ...buildDatasetImportFields(values),
    importMethod: "BROWSER_UPLOAD",
    uploadMode: "MULTIPART",
    clientRequestId,
    source: {
      fileName: file.name,
      sizeBytes: file.size,
      sha256: sha256.toLowerCase(),
    },
  };
}

/** 对象导入仅发送路径和公共字段，后端受理后直接排队。 */
export function buildDatasetObjectImportInput(
  values: DatasetImportValues,
  relativePath: string,
  clientRequestId: string,
): ObjectStorageDatasetImportInput {
  return {
    ...buildDatasetImportFields(values),
    importMethod: "OBJECT_STORAGE",
    clientRequestId,
    source: { relativePath },
  };
}

/** 生成当前页面内校验缓存键，表单或 File 变化后必须重新计算。 */
export function buildDatasetPreparationKey(
  values: DatasetImportValues,
  file: File,
): string {
  return JSON.stringify({
    ...buildDatasetImportFields(values),
    fileName: file.name,
    sizeBytes: file.size,
    lastModified: file.lastModified,
    type: file.type,
  });
}
