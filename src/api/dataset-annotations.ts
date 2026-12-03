import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { getLlmPublishedResults } from "@/api/llm-image-project";
import {
  LLM_DEMO_DATASET_ID,
  LLM_VIDEO_DEMO_DATASET_ID,
  getLlmDesignSamples,
  getLlmVideoDesignSamples,
} from "@/api/llm-image-project/demo-dataset";
import type { LlmPublishedResult } from "@/api/llm-image-project/types";
import seed from "../../mock/data/dataset-annotation-results-v1.json";
import { getRerankCaption, RERANK_DATASET_ID } from "./rerank-workflow";
import { getDatasetAnnotationRun } from "./prompt-templates";
import { getWorkflowDatasetResults } from "./workflow-dataset-run";
import {
  MULTI_SOURCE_DEMO_DATASET_ID,
  getMultiSourceDemoAnnotations,
} from "./multi-source-demo-dataset";

/** 标注来源独立于对象类别、模板映射和导出格式。 */
export type DatasetAnnotationSource = "template" | "coco" | "llm" | "other";
export interface DatasetAnnotationResult extends LlmPublishedResult {
  sourceType: DatasetAnnotationSource;
}
interface Snapshot {
  results: DatasetAnnotationResult[];
}
const STORAGE_KEY = "dataset-annotation-results-v1";

/** 只接受可独立定位且具有完整结果容器的记录；损坏文件不回填样例。 */
function isSnapshot(value: unknown): value is Snapshot {
  if (
    !value ||
    typeof value !== "object" ||
    !("results" in value) ||
    !Array.isArray(value.results)
  )
    return false;
  return value.results.every((row: unknown) => {
    if (!row || typeof row !== "object") return false;
    const item = row as Partial<DatasetAnnotationResult>;
    return (
      typeof item.id === "string" &&
      typeof item.datasetId === "number" &&
      typeof item.sampleId === "string" &&
      typeof item.projectCode === "string" &&
      typeof item.projectName === "string" &&
      typeof item.version === "number" &&
      typeof item.publishedAt === "string" &&
      ["template", "coco", "llm", "other"].includes(item.sourceType ?? "") &&
      item.sample?.id === item.sampleId &&
      typeof item.sample.imageUrl === "string" &&
      Number(item.sample.imageWidth) > 0 &&
      Number(item.sample.imageHeight) > 0 &&
      Boolean(
        item.result &&
          Object.prototype.hasOwnProperty.call(item.result, "raw") &&
          Object.prototype.hasOwnProperty.call(item.result, "current") &&
          Array.isArray(item.result.objects) &&
          Array.isArray(item.result.history) &&
          item.result.tags &&
          typeof item.result.tags === "object" &&
          typeof item.result.caption === "string",
      )
    );
  });
}

/** 首次使用保存局部设计数据；有效空集合不重建，构建模式仍经mock-storage读取。 */
async function readResults(): Promise<DatasetAnnotationResult[]> {
  const saved = await readMockStorage(STORAGE_KEY, isSnapshot);
  if (saved) return saved.results;
  if (!isSnapshot(seed)) throw new Error("Invalid dataset annotation seed");
  await writeMockStorage(STORAGE_KEY, seed);
  return structuredClone(seed.results);
}

/**
 * 按数据集和样本精确读取独立标注来源，聚合已发布模型版本，不发布过程结果。
 * 仅两个设计数据集加载局部mock；真实模型结果继续通过既有业务API读取。
 * 设计图片URL从当前Vite资源恢复，避免JSON中开发路径影响构建部署。
 */
export async function getDatasetAnnotationResults(
  datasetId: number,
  sampleId: string,
): Promise<DatasetAnnotationResult[]> {
  // 仅显式开启本地试点时，画布写回结果才进入数据集详情。
  const workflowResults = __WORKFLOW_EXECUTION__
    ? getWorkflowDatasetResults(datasetId, sampleId)
    : Promise.resolve([]);
  if (datasetId === RERANK_DATASET_ID && import.meta.env.DEV) {
    const [run, captions, workflow] = await Promise.all([
      getDatasetAnnotationRun(datasetId),
      getRerankCaption(sampleId),
      workflowResults,
    ]);
    return [
      ...(run?.results ?? []).filter((item) => item.sampleId === sampleId),
      ...captions,
      ...workflow,
    ];
  }
  if (datasetId === MULTI_SOURCE_DEMO_DATASET_ID) {
    const [published, demoRecords, workflow] = await Promise.all([
      getLlmPublishedResults(datasetId, sampleId),
      getMultiSourceDemoAnnotations(sampleId),
      workflowResults,
    ]);
    return [
      ...published.map((item) => ({ ...item, sourceType: "llm" as const })),
      ...demoRecords,
      ...workflow,
    ];
  }
  const demo =
    datasetId === LLM_DEMO_DATASET_ID ||
    datasetId === LLM_VIDEO_DEMO_DATASET_ID;
  const [published, records, workflow] = await Promise.all([
    getLlmPublishedResults(datasetId, sampleId),
    demo ? readResults() : Promise.resolve([]),
    workflowResults,
  ]);
  const images =
    datasetId === LLM_VIDEO_DEMO_DATASET_ID
      ? getLlmVideoDesignSamples(1, 20).list
      : getLlmDesignSamples(1, 20).list;
  const source = images.find((image) => String(image.id) === sampleId);
  return [
    ...published.map((item) => ({ ...item, sourceType: "llm" as const })),
    ...records.filter(
      (item) => item.datasetId === datasetId && item.sampleId === sampleId,
    ),
    ...workflow,
  ].map((item) => ({
    ...structuredClone(item),
    sample: {
      ...item.sample,
      ...(demo && source?.imagePath ? { imageUrl: source.imagePath } : {}),
    },
  }));
}
