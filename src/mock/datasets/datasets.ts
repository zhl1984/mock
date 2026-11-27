import type {
  CreateDatasetImportInput,
  CreateDatasetImportResult,
  Dataset,
  DatasetSampleListResult,
  DatasetTypeOption,
  StartDatasetImportResult,
  UploadTarget,
} from "@/api/dataset";
import type { DatasetStorageFolders } from "@/api/dataset-storage";
import utils from "@/utils";

const archives = ["zip", "rar", "7z", "tar.gz"];
const types: DatasetTypeOption[] = [
  {
    code: "MEDICAL",
    name: "医学影像",
    itemUnit: "序列",
    formats: [
      {
        code: "DICOM",
        name: "DICOM",
        sourceKinds: ["BROWSER", "S3"],
        fileExtensions: archives,
      },
    ],
  },
  {
    code: "POINT_CLOUD",
    name: "自动驾驶",
    itemUnit: "帧",
    formats: ["NuScenes", "KITTI"].map((name) => ({
      code: name.toUpperCase(),
      name,
      sourceKinds: ["BROWSER", "S3"],
      fileExtensions: archives,
    })),
  },
  {
    code: "IMAGE",
    name: "2D图像",
    itemUnit: "张",
    formats: [
      {
        code: "IMAGES",
        name: "普通图片",
        sourceKinds: ["BROWSER", "S3"],
        fileExtensions: archives,
      },
    ],
  },
  {
    code: "VIDEO",
    name: "视频",
    itemUnit: "段",
    formats: [
      {
        code: "MP4",
        name: "MP4",
        sourceKinds: ["BROWSER", "S3"],
        fileExtensions: archives,
      },
    ],
  },
];

const datasets: Dataset[] = Array.from({ length: 29 }, (_, index) => {
  const type = types[index % types.length]!;
  const id = index === 28 ? 9020261121 : index + 1;
  return {
    id,
    name:
      index === 0
        ? "医学影像样本集"
        : index === 28
          ? "车道线点云样本集"
          : `${type.name}样本集 ${id}`,
    dataType: index === 28 ? "POINT_CLOUD" : type.code,
    status: "SUCCESS",
    itemCount: index === 28 ? 20 : 18 + index,
    projectReferenceCount: index % 5,
    description: index % 3 ? null : "数据清洗与标注示例",
    isDeleted: false,
    createdAt: "2026-10-19T08:00:00Z",
    updatedAt: null,
  };
});

const imports = new Map<
  number,
  {
    dataset: Dataset;
    source: CreateDatasetImportInput["source"];
    uploaded: boolean;
    started: boolean;
  }
>();
let nextId = 710001;

/** 获取独立的类型与导入配置副本。 */
export function listDatasetTypes(): DatasetTypeOption[] {
  return utils.cloneDeep(types);
}

/** 返回已就绪摘要，已上传但未启动的记录不进入目录。 */
export function listDatasets(): Dataset[] {
  return utils.cloneDeep(
    datasets.filter((row) => row.status === "SUCCESS" && !row.isDeleted),
  );
}

/** 分配会话内上传目标，用文件名称和大小关联后续确认。 */
export function prepareDatasetImport(
  input: CreateDatasetImportInput,
): CreateDatasetImportResult {
  const type = types.find((row) => row.code === input.dataType);
  if (
    !input.datasetName.trim() ||
    !type?.formats.some((row) => row.code === input.dataFormat)
  )
    throw new Error("请选择可用的数据集类型和格式");
  if (
    !input.source.fileName ||
    input.source.sizeBytes <= 0 ||
    input.source.sizeBytes > 5_000_000_000
  )
    throw new Error("导入文件必须大于 0 字节且不超过 5GB");
  const id = nextId++;
  imports.set(id, {
    dataset: {
      id,
      name: input.datasetName.trim(),
      dataType: input.dataType,
      status: null,
      itemCount: 18,
      projectReferenceCount: 0,
      description: input.description ?? null,
      isDeleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: null,
    },
    source: { ...input.source },
    uploaded: false,
    started: false,
  });
  return {
    datasetId: id,
    importId: id,
    uploadTarget: {
      method: "PUT",
      url: `mock:dataset-import/${id}`,
      headers: {},
      expiresInSeconds: 0,
    },
  };
}

/** 检查选中文件和导入记录匹配，只记录文件元信息。 */
export function confirmDatasetSource(target: UploadTarget, file: File): void {
  const match = /^mock:dataset-import\/(\d+)$/.exec(target.url);
  const item = match && imports.get(Number(match[1]));
  if (
    !item ||
    item.source.fileName !== file.name ||
    item.source.sizeBytes !== file.size
  )
    throw new Error("文件与导入记录不匹配");
  item.uploaded = true;
}

/** 上传确认后登记样例，重复启动不会生成重复数据集。 */
export function finishDatasetImport(id: number): StartDatasetImportResult {
  const item = imports.get(id);
  if (!item?.uploaded) throw new Error("请先上传导入文件");
  if (!item.started) {
    item.started = true;
    datasets.unshift({
      ...item.dataset,
      status: "SUCCESS",
      updatedAt: new Date().toISOString(),
    });
  }
  return { importId: id, status: "SUCCESS", phase: "COMPLETED" };
}

/** 按实际摘要数量分页，预览复用随应用部署的图片。 */
export function listDatasetSamples(
  id: number,
  page: number,
  pageSize: number,
): DatasetSampleListResult {
  const dataset = datasets.find(
    (row) => row.id === id && !row.isDeleted && row.status === "SUCCESS",
  );
  if (!dataset) throw new Error("未找到数据集样本");
  const start = (page - 1) * pageSize;
  const list = Array.from(
    { length: Math.max(0, Math.min(dataset.itemCount - start, pageSize)) },
    (_, offset) => {
      const index = start + offset;
      const file =
        dataset.dataType === "MEDICAL"
          ? "024.png"
          : `road-${String((index % 36) + 1).padStart(2, "0")}.jpg`;
      const media =
        dataset.dataType === "MEDICAL"
          ? "images/medical/hu"
          : "media/semantic-search";
      return {
        id: index + 1,
        name: file,
        filePath: file,
        imagePath: `${import.meta.env.BASE_URL}${media}/${file}`,
        ingestedAt: dataset.createdAt,
      };
    },
  );
  return { list, total: dataset.itemCount, page, pageSize };
}

/** 列出商户样例根目录下的一级目录及可续读页。 */
export function listDatasetStorageFolders(
  merchantId: string,
  cursor?: string,
): DatasetStorageFolders {
  if (!/^[\w-]+$/.test(merchantId) || (cursor !== undefined && cursor !== "20"))
    throw new Error("无法读取该商户的目录");
  const names = [
    "训练集",
    "验证集",
    "测试集",
    "道路视频",
    "医学影像",
    ...Array.from({ length: 19 }, (_, index) => `样本批次${index + 1}`),
  ];
  const start = Number(cursor ?? 0);
  return {
    address: `s3://merchant-${merchantId}/datasets/`,
    cursor: start === 0 ? "20" : null,
    folders: names
      .slice(start, start + 20)
      .map((name) => ({ name, path: `${name}/` })),
  };
}
