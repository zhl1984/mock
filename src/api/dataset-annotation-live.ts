import { i18n } from "@/locales";
import { toSeetaCloudFetchUrl } from "./semantic-search/remote";
import { getDatasetSamplesApi, type DatasetSample } from "./dataset";
import {
  preparePromptTrialImage,
  preparePromptTrialSample,
  runPromptTemplateTrial,
} from "./prompt-template-trial";
import type { DatasetAnnotationResult } from "./dataset-annotations";
import type { DatasetAnnotationRun, PromptTemplate } from "./prompt-templates";
import type { JsonValue } from "./llm-image-project/types";
import { resolvePromptSystemVariables } from "@/views/prompt-templates/form/prompt-variables";

/** Preserve the model's format; only parse complete JSON or a complete JSON fence. */
function readOutput(output: string): JsonValue {
  const trimmed = output.trim();
  if (!/^(?:\{|\[|```json\b)/i.test(trimmed)) return output;
  const fenced = /^```json\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  try {
    return JSON.parse(fenced?.[1] ?? trimmed) as JsonValue;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return output;
  }
}

/** Run the saved prompt with the same model service used by template testing. */
export async function annotateValidationDataset(
  datasetId: number,
  total: number,
  template: PromptTemplate,
  previous: DatasetAnnotationResult[] = [],
  onProgress?: (completed: number) => void,
  workflow?: {
    id: string;
    name: string;
    model: string;
    samples: DatasetSample[];
    version: number;
    canRun: () => boolean;
  },
): Promise<DatasetAnnotationRun> {
  const failure = i18n.global.t("datasetImport.annotationStartFailed");
  const { list, total: actual } = workflow
    ? { list: workflow.samples, total }
    : await getDatasetSamplesApi({
        datasetId,
        pageSize: total,
      });
  if (list.length !== total || actual !== total) throw new Error(failure);
  const submittedAt = new Date().toISOString();
  const results = [...previous];
  const existing = new Set(previous.map(({ sampleId }) => sampleId));
  const pending = list.filter(({ id }) => !existing.has(String(id)));
  let lastError: unknown;
  onProgress?.(results.length);
  // Bound concurrency on the shared worker and keep successful samples on partial failure.
  await Promise.all(
    [
      pending.filter((_, i) => i % 2 === 0),
      pending.filter((_, i) => i % 2 === 1),
    ].map(async (batch) => {
      for (const sample of batch) {
        try {
          if (workflow && !workflow.canRun()) throw new Error(failure);
          if (
            !sample.imagePath ||
            (!workflow && (!sample.width || !sample.height))
          )
            throw new Error(failure);
          const url = new URL(sample.imagePath, window.location.origin);
          if (!["http:", "https:"].includes(url.protocol))
            throw new Error(failure);
          const response = await fetch(toSeetaCloudFetchUrl(url));
          if (!response.ok) throw new Error(failure);
          const file = new File([await response.blob()], sample.name ?? "");
          const prepared = workflow
            ? await preparePromptTrialSample(file)
            : undefined;
          const image =
            prepared?.image ?? (await preparePromptTrialImage(file));
          const prompt = resolvePromptSystemVariables(template.prompt, {
            imageName: sample.name ?? String(sample.id),
            width: prepared?.width ?? sample.width!,
            height: prepared?.height ?? sample.height!,
          });
          const { output } = await runPromptTemplateTrial(
            prompt,
            image,
            workflow?.model,
            workflow?.canRun,
          );
          const value = readOutput(output);
          const sampleId = String(sample.id);
          results.push({
            id: `dataset-model:${submittedAt}:${sampleId}`,
            datasetId,
            sampleId,
            projectCode: workflow?.id ?? template.id,
            projectName: workflow?.name ?? template.name,
            version: workflow?.version ?? 1,
            publishedAt: submittedAt,
            sourceType: "llm",
            sample: {
              id: sampleId,
              name: sample.name ?? sampleId,
              imageUrl: sample.imagePath,
              imageWidth: prepared?.original.width ?? sample.width!,
              imageHeight: prepared?.original.height ?? sample.height!,
            },
            result: {
              raw: value,
              current: value,
              caption: typeof value === "string" ? value : "",
              objects: [],
              tags: {},
              history: [],
            },
          });
          onProgress?.(results.length);
        } catch (cause) {
          lastError = cause;
        }
      }
    }),
  );
  return {
    submittedAt,
    total,
    templateId: template.id,
    prompt: template.prompt,
    completed: results.length,
    status: results.length === total ? "completed" : "failed",
    retry: previous.length > 0,
    results,
    ...(lastError
      ? { error: lastError instanceof Error ? lastError.message : failure }
      : {}),
  };
}
