import {
  preparePromptTrialSample,
  runPromptTemplateTrial,
} from "@/api/prompt-template-trial";
import { loadWorkflowSampleImage } from "@/api/workflow-resources";
import { finishGeneration, pendingGenerationTasks } from "./domain";
import { previewLlmResult, replaceMappedOutput } from "./mapping";
import { llmError, llmText } from "./messages";
import type {
  JsonValue,
  LlmImageConfig,
  LlmImageProject,
  LlmInputSample,
} from "./types";

/** Use the published prompt and model to generate one sample with original-image coordinates. */
async function generateSample(config: LlmImageConfig, sample: LlmInputSample) {
  const file = await loadWorkflowSampleImage({
    id: sample.id,
    name: sample.name,
    imagePath: sample.imageUrl,
  });
  const image = await preparePromptTrialSample(file);
  const prompt = config.prompt
    .replace(/\{image_width\}/g, String(image.width))
    .replace(/\{image_height\}/g, String(image.height));
  const response = await runPromptTemplateTrial(
    prompt,
    image.image,
    config.modelId,
  );
  const text = response.output.trim();
  const fence = /^```json\s*([\s\S]*?)\s*```$/i.exec(text);
  const raw: JsonValue = JSON.parse(fence?.[1] ?? text);
  const { mapping, templateMappings } = config;
  const bindings = Object.assign(
    Object.create(null) as Record<string, string>,
    templateMappings,
  );
  const parsed = previewLlmResult(
    raw,
    mapping,
    image.width,
    image.height,
    bindings,
  );
  if (parsed.objects.some((item) => !item.mappedLabel))
    throw llmError("invalidLabel");
  const sx = sample.imageWidth / image.width;
  const sy = sample.imageHeight / image.height;
  for (const item of parsed.objects) {
    const [x1, y1, x2, y2] = item.bbox;
    item.bbox = [x1 * sx, y1 * sy, x2 * sx, y2 * sy];
    if (item.points)
      item.points = item.points.map(({ x, y }) => ({ x: x * sx, y: y * sy }));
  }
  return {
    raw,
    current: replaceMappedOutput(
      raw,
      mapping,
      parsed.objects,
      parsed.tags,
      parsed.caption,
      sample.imageWidth,
      sample.imageHeight,
    ),
    ...parsed,
    history: [],
  };
}

/** Process one explicit project task, preserving successes and retaining per-sample errors. */
export async function generateWorkflowPending(
  project: LlmImageProject,
  taskId: string,
) {
  for (const task of pendingGenerationTasks(project, taskId)) {
    task.generation = "running";
    for (const sample of task.samples) {
      if (sample.status === "generated" && sample.result) continue;
      try {
        sample.result = await generateSample(project.config, sample);
        sample.status = "generated";
        delete sample.error;
      } catch (cause) {
        sample.status = "failed";
        sample.error =
          cause instanceof Error ? cause.message : llmText("failed");
      }
    }
    finishGeneration(task);
  }
}
