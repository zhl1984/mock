import { readMockStorage, compareAndSwapMockStorage } from "@/api/mock-storage";
import { i18n } from "@/locales";
import type { WorkflowGraph } from "./ops-workflows";
import type { ModelConfigRecord, UpdateModelConfigInput } from "./model-config";
import type { DatasetAnnotationResult } from "./dataset-annotations";

export const RERANK_WORKFLOW_ID = "WF-1002";
export const RERANK_DATASET_ID = 20261127120000;
export const RERANK_CAPTION_TEMPLATE_ID = "000003";
export const RERANK_TEXT_ID = 202611270006;
export const RERANK_VISUAL = "Qwen3-VL-Reranker-2B";
export const RERANK_TEXT = "Qwen3-Reranker-0.6B";
export const RERANK_QUERY = "道路上正在行驶或停靠的车辆";
const textRevision = "e61197ed45024b0ed8a2d74b80b4d909f1255473";
const key = "rerank-validation-model-v1";
type ModelState = { deleted: true } | { model: ModelConfigRecord };
type Evidence = {
  datasetId: number;
  query: string;
  captionModel: string;
  captionPrompt: string;
  samples: {
    id: number;
    name: string;
    width: number;
    height: number;
    caption: string;
  }[];
  runs: {
    model: string;
    revision: string;
    durationSeconds: number;
    scores: { sampleId: number; score: number }[];
  }[];
};

/** Private demo evidence is read through the local file API and never bundled. */
async function readEvidence(): Promise<Evidence> {
  const evidence = await readMockStorage(
    "rerank-workflow-evidence",
    (value): value is Evidence => {
      if (!value || typeof value !== "object") return false;
      const record = value as Partial<Evidence>;
      return (
        record.datasetId === RERANK_DATASET_ID &&
        record.query === RERANK_QUERY &&
        typeof record.captionModel === "string" &&
        typeof record.captionPrompt === "string" &&
        Array.isArray(record.samples) &&
        Array.isArray(record.runs)
      );
    },
  );
  if (!evidence) throw new Error(i18n.global.t("opsCanvas.rerank.invalid"));
  return evidence;
}

/** The installation identity remains separate from the editable display name. */
function isState(value: unknown): value is ModelState {
  return (
    !!value &&
    typeof value === "object" &&
    (("deleted" in value && value.deleted === true) ||
      ("model" in value &&
        !!value.model &&
        typeof value.model === "object" &&
        "modelId" in value.model &&
        value.model.modelId === RERANK_TEXT_ID &&
        "modelName" in value.model &&
        typeof value.model.modelName === "string"))
  );
}

/** Load the local catalog entry without calling the production model API. */
export async function getRerankValidationModel(): Promise<ModelConfigRecord | null> {
  if (!import.meta.env.DEV) return null;
  const saved = await readMockStorage(key, isState);
  if (saved) return "model" in saved ? saved.model : null;
  return {
    modelId: RERANK_TEXT_ID,
    modelName: RERANK_TEXT,
    apiEndpoint: "",
    apiProtocol: "LOCAL_REPLAY",
    labels: [],
    accuracy: null,
    versionNo: textRevision,
    latestVersionId: 1,
    createdAt: "2026-11-27T04:00:00.000Z",
    updatedAt: "2026-11-27T04:00:00.000Z",
    createdBy: 0,
    updatedBy: 0,
    selfIterationEnabled: false,
    selfIterationSupported: false,
    status: "ENABLED",
    modelDesc: "图片中文描述文本重排；本地回放演示环境运行记录。",
  };
}

/** Save or remove the local record atomically; a deleted entry stays deleted. */
export async function updateRerankValidationModel(
  change: UpdateModelConfigInput | boolean | null,
): Promise<void> {
  const prev = await readMockStorage(key, isState);
  const model = prev
    ? "model" in prev
      ? prev.model
      : null
    : await getRerankValidationModel();
  if (!model)
    throw new Error(i18n.global.t("modelConfig.feedback.operationFailed"));
  const next: ModelState =
    change === null
      ? { deleted: true }
      : {
          model: {
            ...model,
            ...(typeof change === "boolean"
              ? { status: change ? "ENABLED" : "DISABLED" }
              : {
                  modelName: change.modelName,
                  modelDesc: change.modelDesc,
                  apiEndpoint: change.apiEndpoint,
                }),
            updatedAt: new Date().toISOString(),
          },
        };
  if (!(await compareAndSwapMockStorage(key, prev, next)))
    throw new Error(i18n.global.t("modelConfig.feedback.operationFailed"));
}

/** Adapt observed Chinese captions to the existing read-only result panel. */
export async function getRerankCaption(
  sampleId: string,
): Promise<DatasetAnnotationResult[]> {
  const evidence = await readEvidence();
  const item = evidence.samples.find(
    (sample) => String(sample.id) === sampleId,
  );
  if (!item) return [];
  const raw = item.caption;
  return [
    {
      id: `rerank-caption:${sampleId}`,
      datasetId: RERANK_DATASET_ID,
      sampleId,
      projectCode: RERANK_CAPTION_TEMPLATE_ID,
      projectName: "图片中文描述",
      version: 1,
      publishedAt: "2026-11-27T04:00:00.000Z",
      sourceType: "llm",
      sample: {
        id: sampleId,
        name: item.name,
        imageUrl: "",
        imageWidth: item.width,
        imageHeight: item.height,
      },
      result: {
        raw,
        current: raw,
        caption: item.caption,
        tags: {},
        objects: [],
        history: [],
      },
    },
  ];
}

/** Replay only the recorded query, checking the input path for the selected model. */
export async function replayRerankWorkflow(graph: WorkflowGraph) {
  const evidence = await readEvidence();
  const source = graph.nodes.find((n) => n.type === "RerankValidationSource");
  const rank = graph.nodes.find((n) => n.type === "RerankValidationModel");
  const output = graph.nodes.find((n) => n.type === "RerankValidationOutput");
  const prompt = graph.nodes.find((n) => n.type === "RerankValidationPrompt");
  const caption = graph.nodes.find((n) => n.type === "RerankValidationCaption");
  const connected = (from: string, to: string, port: string) =>
    graph.links.some(
      (l) =>
        l.from === from && l.to === to && l.output === port && l.input === port,
    );
  if (
    !source ||
    !rank ||
    !output ||
    !connected(rank.id, output.id, "JSON") ||
    source.params.validationDataset !== RERANK_DATASET_ID ||
    source.params.validationQuery !== evidence.query
  )
    throw new Error(i18n.global.t("opsCanvas.rerank.invalid"));
  const model = rank.params.rerankValidationModel;
  const text = model === RERANK_TEXT;
  if (
    text
      ? !prompt ||
        !caption ||
        !connected(source.id, caption.id, "SAMPLES") ||
        !connected(prompt.id, caption.id, "PROMPT") ||
        !connected(caption.id, rank.id, "CAPTIONS")
      : !connected(source.id, rank.id, "SAMPLES")
  )
    throw new Error(i18n.global.t("opsCanvas.rerank.invalid"));
  const run = evidence.runs.find((entry) => entry.model === model);
  if (!run) throw new Error(i18n.global.t("opsCanvas.rerank.invalid"));
  if (
    model === RERANK_TEXT &&
    (await getRerankValidationModel())?.status !== "ENABLED"
  )
    throw new Error(i18n.global.t("opsCanvas.rerank.unavailable"));
  if (text) {
    // Text scores were generated from one specific prompt and caption snapshot.
    const { getDatasetPromptSettings, listDatasetPromptTemplates } =
      await import("./prompt-templates");
    const settings = await getDatasetPromptSettings(RERANK_DATASET_ID);
    const template =
      settings.enabled && settings.templateId === RERANK_CAPTION_TEMPLATE_ID
        ? (await listDatasetPromptTemplates()).find(
            ({ id }) => id === settings.templateId,
          )
        : undefined;
    if (template?.prompt !== evidence.captionPrompt)
      throw new Error(i18n.global.t("opsCanvas.rerank.captionMismatch"));
  }
  return {
    ...run,
    query: evidence.query,
    text,
    results: run.scores.map((score) => {
      const sample = evidence.samples.find(
        (item) => item.id === score.sampleId,
      );
      if (!sample) throw new Error(i18n.global.t("opsCanvas.rerank.invalid"));
      return { ...score, sample };
    }),
  };
}
