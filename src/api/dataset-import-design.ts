import { i18n } from "@/locales";
import { VIDEO_DATASET_TYPE } from "./dataset-type-codes";
import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import {
  createDatasetImportApi,
  startDatasetImportApi,
  uploadDatasetSource,
  type Dataset,
  type DatasetTypeOption,
} from "@/api/dataset";
import {
  createSearchImport,
  type SearchImportStage,
} from "@/api/semantic-search";

export type ImportDataType = "medical" | "autonomous" | "image" | "video";

/** 自动驾驶、图像和视频共用处理设置，医学影像沿用原导入。 */
export function supportsDatasetProcessing(type?: ImportDataType): boolean {
  return type === "autonomous" || type === "image" || type === "video";
}

export interface ImportPlatformFormat {
  dataType: string;
  dataFormat: string;
  fileExtensions: string[];
}
export interface UnifiedImportInput {
  name: string;
  description: string;
  dataType: ImportDataType;
  format: string;
  sceneIds: number[];
  source: "browser" | "storage";
  file?: File;
  directory: string;
  scanId?: string;
  autoVector: boolean;
  frameInterval?: number | null;
  onProgress?: (percent: number) => void;
  onStage?: (stage: SearchImportStage) => void;
}
export interface ImportScan {
  id: string;
  directory: string;
  format: string;
  count: number;
  failed: number;
  categories: string[];
}
export interface ImportDesignRecord {
  dataset: Dataset;
  type: ImportDataType;
  format: string;
  sceneIds: number[];
  source: "browser" | "storage";
  sourceName: string;
  autoVector: boolean;
  frameInterval: number | null;
  failed: number;
}
export interface ImportDesignState {
  schema: number;
  maxArchiveBytes: number;
  frameInterval: number | null;
  types: { value: ImportDataType; formats: string[] }[];
  storage: { bucketPrefix: string; root: string; available: boolean };
  scanSamples: Record<
    string,
    { count: number; failed: number; categories: string[] }
  >;
  records: ImportDesignRecord[];
}
const KEY = "dataset-unified-import-v09";
const tr = (key: string) => i18n.global.t(`datasetImport.${key}`);

/** 设计快照独立校验，损坏数据不自动回退或覆盖。 */
function isImportState(value: unknown): value is ImportDesignState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<ImportDesignState>;
  return (
    state.schema === 1 &&
    Number.isFinite(state.maxArchiveBytes) &&
    Array.isArray(state.types) &&
    !!state.storage &&
    typeof state.storage.root === "string" &&
    !!state.scanSamples &&
    Array.isArray(state.records) &&
    state.records.every(
      (r) =>
        !!r.dataset &&
        Number.isSafeInteger(r.dataset.id) &&
        Array.isArray(r.sceneIds),
    )
  );
}
/** 新交互配置及设计结果异步读取项目文件；不保存真实文件与存储密钥。 */
export async function getUnifiedImportState(): Promise<ImportDesignState> {
  const state = await readMockStorage(KEY, isImportState);
  if (!state) throw new Error(tr("loadFailed"));
  // 已保存的导入记录保留，补齐旧快照缺失的连续帧配置。
  return {
    ...state,
    types: state.types.map((type) => {
      if (type.value !== "image" || type.formats.includes("image-sequence")) return type;
      const formats = [...type.formats];
      formats.splice(formats.indexOf("images") + 1, 0, "image-sequence");
      return { ...type, formats };
    }),
    scanSamples: {
      "image-sequence": { count: 24, failed: 0, categories: [] },
      ...state.scanSamples,
    },
  };
}
/** 压缩载体独立于内部数据格式，支持复合后缀与精确容量边界。 */
export function archiveValidation(
  file: Pick<File, "name" | "size">,
  maxBytes: number,
): string | undefined {
  if (!/\.(zip|rar|7z|tar\.gz)$/i.test(file.name)) return "archiveOnly";
  if (file.size <= 0) return "emptyFile";
  if (file.size > maxBytes) return "tooLarge";
  return undefined;
}
/** 当前真实检索服务的已部署载体边界，避免把界面5GB上限当作服务已支持。 */
export function searchImageArchiveValidation(
  file: Pick<File, "name" | "size">,
): string | undefined {
  if (!/\.zip$/i.test(file.name)) return "searchImageZipOnly";
  if (file.size > 512 * 1024 * 1024) return "searchImageTooLarge";
  return undefined;
}
/** 只接收商户根路径下的相对目录；编码路径、反斜杠和协议均不接受。 */
export function isStorageSubdirectory(value: string): boolean {
  const directory = value.trim();
  return (
    !!directory &&
    !/^(\/|[a-z]+:)/i.test(directory) &&
    !/[\\%]/.test(directory) &&
    [...directory].every((character) => character.charCodeAt(0) >= 32) &&
    directory.split("/").every((part) => part !== ".." && part !== ".")
  );
}
/** 从后端格式名称/编码匹配，保留已有类型编码，不把新UI枚举发给旧接口。 */
export function resolvePlatformFormat(
  types: DatasetTypeOption[],
  typeFamily: ImportDataType,
  format: string,
): ImportPlatformFormat | undefined {
  const aliases: Record<string, string[]> = {
    dicom: ["dicom"],
    nuscenes: ["nuscenes"],
    kitti: ["kitti"],
    images: ["image", "images", "图片", "普通图片"],
    coco: ["coco"],
    mp4: ["mp4"],
  };
  for (const type of types) {
    const family = platformTypeFamily(type);
    if (family && family !== typeFamily) continue;
    const found = type.formats.find((item) =>
      (aliases[format] ?? [format.toLowerCase()]).some(
        (key) =>
          item.code.toLowerCase() === key ||
          item.name.toLowerCase().replace(/\s+zip$/i, "") === key,
      ),
    );
    if (found)
      return {
        dataType: type.code,
        dataFormat: found.code,
        fileExtensions: found.fileExtensions,
      };
  }
  return undefined;
}
/** 新目录引用尚无平台协议，局部样例只返回扫描展示，不读取或复制真实桶。 */
export async function scanUnifiedImportDirectory(
  directory: string,
  format: string,
): Promise<ImportScan> {
  // 空串明确表示已配置的商户根目录；非空目录仍保持原有范围校验。
  if (directory !== "" && !isStorageSubdirectory(directory))
    throw new Error(tr("invalidDirectory"));
  const state = await getUnifiedImportState();
  const sample = state.scanSamples[format];
  if (!state.storage.available || !sample)
    throw new Error(tr("storageUnavailable"));
  return {
    ...structuredClone(sample),
    id: `${format}:${directory.trim()}`,
    directory: directory.trim(),
    format,
  };
}
/** 当前页提交校验：浏览器文件与目录扫描按实际来源检查，模板配置不作为导入前置条件。 */
function validateInput(
  input: UnifiedImportInput,
  state: ImportDesignState,
  platform?: ImportPlatformFormat,
): void {
  if (
    !input.name.trim() ||
    !state.types.some(
      (t) =>
        t.value === input.dataType &&
        (t.formats.includes(input.format) ||
          platform?.dataFormat === input.format),
    )
  )
    throw new Error(tr("required"));
  if (input.source === "browser") {
    if (!input.file) throw new Error(tr("fileRequired"));
    const error = archiveValidation(input.file, state.maxArchiveBytes);
    if (error) throw new Error(tr(error));
  } else if (
    (input.directory !== "" && !isStorageSubdirectory(input.directory)) ||
    input.scanId !== `${input.format}:${input.directory.trim()}`
  ) {
    throw new Error(tr("scanFirst"));
  }
  if (
    input.frameInterval != null &&
    (!Number.isFinite(input.frameInterval) || input.frameInterval <= 0)
  )
    throw new Error(tr("intervalInvalid"));
}
/** 浏览器已支持的生产格式继续原直传流程；失败直接抛出，不以Mock冒充成功。 */
async function submitPlatformImport(
  input: UnifiedImportInput,
  platform: ImportPlatformFormat,
): Promise<number> {
  const file = input.file!;
  const prepared = await createDatasetImportApi({
    datasetName: input.name.trim(),
    description: input.description.trim() || null,
    dataType: platform.dataType,
    dataFormat: platform.dataFormat,
    source: { fileName: file.name, sizeBytes: file.size },
  });
  if (String(prepared.code) !== "0")
    throw new Error(prepared.message || tr("failed"));
  if (!prepared.data?.uploadTarget || prepared.data.importId == null)
    throw new Error(tr("failed"));
  await uploadDatasetSource(prepared.data.uploadTarget, file);
  input.onProgress?.(100);
  const started = await startDatasetImportApi(prepared.data.importId);
  if (String(started.code) !== "0")
    throw new Error(started.message || tr("failed"));
  return prepared.data.datasetId;
}
/** 普通图片优先真实检索导入；其他格式保留原生产契约及已标明的设计边界。 */
export async function submitUnifiedDatasetImport(
  input: UnifiedImportInput,
  platform?: ImportPlatformFormat,
): Promise<{ id: number; preview: boolean }> {
  const state = await getUnifiedImportState();
  validateInput(input, state, platform);
  const file = input.file;
  // 普通图片必须与场景检索共用真实MinIO和向量服务，不能被生产格式分支截走。
  if (
    input.source === "browser" &&
    input.dataType === "image" &&
    input.format === "images" &&
    file
  ) {
    const archiveError = searchImageArchiveValidation(file);
    if (archiveError) throw new Error(tr(archiveError));
    const result = await createSearchImport({
      ...input,
      files: [file],
      count: 1,
    });
    return { id: result.id, preview: false };
  }
  const allowed = platform?.fileExtensions.some((extension) =>
    file?.name.toLowerCase().endsWith(`.${extension.toLowerCase()}`),
  );
  // COCO原始标注保留、视频策略及目录引用的正式协议未接入，不能误发给普通图片接口。
  if (
    input.source === "browser" &&
    platform &&
    allowed &&
    input.format !== "image-sequence" &&
    input.format !== "coco" &&
    input.format !== "mp4"
  ) {
    const id = await submitPlatformImport(input, platform);
    return { id, preview: false };
  }
  const sample = state.scanSamples[input.format];
  if (!sample) throw new Error(tr("failed"));
  const id =
    Math.max(890000, ...state.records.map((record) => record.dataset.id)) + 1;
  const now = new Date().toISOString();
  const typeCodes: Record<ImportDataType, string> = {
    medical: "DICOM",
    autonomous: input.format === "kitti" ? "KITTI" : "nuScenes",
    image: "IMAGE",
    video: VIDEO_DATASET_TYPE,
  };
  const record: ImportDesignRecord = {
    dataset: {
      id,
      name: input.name.trim(),
      description: input.description.trim() || null,
      dataType: typeCodes[input.dataType],
      status: "SUCCESS",
      itemCount: sample.count,
      projectReferenceCount: 0,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    type: input.dataType,
    format: input.format,
    sceneIds: [...input.sceneIds],
    source: input.source,
    sourceName:
      input.source === "browser"
        ? file!.name
        : state.storage.root + input.directory.trim(),
    autoVector: supportsDatasetProcessing(input.dataType) && input.autoVector,
    frameInterval:
      input.format === "mp4"
        ? (input.frameInterval ?? state.frameInterval ?? 1)
        : null,
    failed: sample.failed,
  };
  // 保存成功才返回，不持久化File，不把设计元数据当作真实标注解析结果。
  await writeMockStorage(KEY, {
    ...state,
    records: [...state.records, record],
  });
  return { id, preview: true };
}

/** 设计设置只更新当前记录，保存完成后由Store整体替换快照。 */
export async function updateUnifiedImportSettings(
  id: number,
  patch: { sceneIds?: number[]; autoVector?: boolean },
): Promise<void> {
  const state = await getUnifiedImportState();
  if (!state.records.some((record) => record.dataset.id === id))
    throw new Error(tr("failed"));
  await writeMockStorage(KEY, {
    ...state,
    records: state.records.map((record) =>
      record.dataset.id === id ? { ...record, ...patch } : record,
    ),
  });
}

/** 仅按后端已有类型语义保留兼容格式，不把点云或医疗编码改写成IMAGE。 */
export function platformTypeFamily(
  type: DatasetTypeOption,
): ImportDataType | undefined {
  const name = type.code + " " + type.name;
  if (/dicom|medical|医疗|医学/i.test(name)) return "medical";
  if (/kitti|nuscenes|lidar|point|点云|自驾|驾驶/i.test(name))
    return "autonomous";
  if (/video|视频|音视频/i.test(name)) return "video";
  if (/image|图像|图片/i.test(name)) return "image";
  return undefined;
}
