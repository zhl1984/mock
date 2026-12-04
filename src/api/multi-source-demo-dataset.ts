import { IMAGE_ANNOTATION_SAMPLES } from "@/api/image-annotation-samples";
import type { Dataset, DatasetSampleListResult } from "@/api/dataset";
import type { DatasetAnnotationResult } from "@/api/dataset-annotations";
import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { i18n } from "@/locales";
import seed from "../../mock/data/multi-source-annotation-demo-v1.json";

/** 单样本 2D 多来源标注演示数据集独立主键，避免与既有样例或真实数据集冲突。 */
export const MULTI_SOURCE_DEMO_DATASET_ID = 920031;
/** 单样本演示数据集唯一的 2D 图片样本主键。 */
export const MULTI_SOURCE_DEMO_SAMPLE_ID = 9200310;

const STORAGE_KEY = "multi-source-annotation-demo-v1";
const DEMO_CREATED_AT = "2026-12-03T09:30:00.000Z";
const DEMO_SAMPLE = IMAGE_ANNOTATION_SAMPLES[0]!;

interface DemoSnapshot {
  results: DatasetAnnotationResult[];
}

/** 校验单样本多来源标注快照结构，避免损坏存储静默回退。 */
function isDemoSnapshot(value: unknown): value is DemoSnapshot {
  if (
    !value ||
    typeof value !== "object" ||
    !("results" in value) ||
    !Array.isArray(value.results)
  ) {
    return false;
  }
  return value.results.every((row: unknown) => {
    if (!row || typeof row !== "object") return false;
    const item = row as Partial<DatasetAnnotationResult>;
    return (
      typeof item.id === "string" &&
      item.datasetId === MULTI_SOURCE_DEMO_DATASET_ID &&
      typeof item.sampleId === "string" &&
      ["template", "coco", "llm", "other"].includes(item.sourceType ?? "") &&
      Boolean(
        item.sample &&
          item.result &&
          Array.isArray(item.result.objects) &&
          item.result.tags &&
          typeof item.result.tags === "object" &&
          typeof item.result.caption === "string",
      )
    );
  });
}

/** 返回仅含 1 张 2D 样本图片的独立演示数据集元信息。 */
export function getMultiSourceDemoDataset(): Dataset {
  return {
    id: MULTI_SOURCE_DEMO_DATASET_ID,
    sceneIds: [11],
    name: i18n.global.t("datasetManagement.detail.multiSourceDemoDataset"),
    dataType: "IMAGE",
    dataFormat: "COCO",
    status: "SUCCESS",
    itemCount: 1,
    projectReferenceCount: 1,
    description: i18n.global.t(
      "datasetManagement.detail.multiSourceDemoDescription",
    ),
    isDeleted: false,
    createdAt: DEMO_CREATED_AT,
    updatedAt: DEMO_CREATED_AT,
  };
}

/** 按分页返回该演示数据集唯一的 2D 样本图片，包含完整分辨率与原文件路径信息。 */
export function getMultiSourceDemoSamples(
  datasetId: number,
  page: number,
  pageSize: number,
): DatasetSampleListResult | undefined {
  if (datasetId !== MULTI_SOURCE_DEMO_DATASET_ID) return undefined;
  return {
    list:
      page === 1
        ? [
            {
              id: MULTI_SOURCE_DEMO_SAMPLE_ID,
              name: DEMO_SAMPLE.imageName,
              imagePath: DEMO_SAMPLE.imageUrl,
              filePath: `coco-road-demo/${DEMO_SAMPLE.imageName}`,
              width: DEMO_SAMPLE.imageWidth,
              height: DEMO_SAMPLE.imageHeight,
              ingestedAt: DEMO_CREATED_AT,
              vectorState: "ready",
            },
          ]
        : [],
    total: 1,
    page,
    pageSize,
  };
}

/** 读取单样本演示数据的三类标注（标签模板、COCO、大模型），并绑定当前 Vite 资源地址。 */
export async function getMultiSourceDemoAnnotations(
  sampleId: string,
): Promise<DatasetAnnotationResult[]> {
  let rows: DatasetAnnotationResult[];
  const saved = await readMockStorage(STORAGE_KEY, isDemoSnapshot);
  if (saved) {
    rows = saved.results;
  } else {
    if (!isDemoSnapshot(seed)) {
      throw new Error("Invalid multi-source annotation demo seed");
    }
    await writeMockStorage(STORAGE_KEY, seed);
    rows = seed.results;
  }
  return rows
    .filter((item) => item.sampleId === sampleId)
    .map((item) => ({
      ...structuredClone(item),
      sample: {
        ...item.sample,
        imageUrl: DEMO_SAMPLE.imageUrl,
        imageWidth: DEMO_SAMPLE.imageWidth,
        imageHeight: DEMO_SAMPLE.imageHeight,
      },
    }));
}
