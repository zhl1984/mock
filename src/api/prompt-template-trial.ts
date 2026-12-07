import { i18n } from "@/locales";
import {
  liveSearchRoot,
  loadRemoteState,
  remoteRequest,
} from "@/api/semantic-search/remote";

/** Coordinate grid used by the demo grounding model for both axes. */
export const DEMO_DETECTION_GRID = 1000;

export interface PromptTemplateTrial {
  output: string;
  model: string;
  elapsedMs: number;
  detectionGrid?: number;
}

/** Match the scene annotation service's visual input grid to prevent a second resize. */
export async function preparePromptTrialImage(file: File): Promise<string> {
  return (await preparePromptTrialSample(file)).image;
}

/** Retain input and original dimensions so workflow mappings can return original-image coordinates. */
export async function preparePromptTrialSample(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height));
    // The worker uses 28px steps and a minimum of two steps on each axis.
    const gridSize = (side: number) =>
      Math.max(56, Math.floor((side * scale) / 28) * 28);
    const canvas = document.createElement("canvas");
    canvas.width = gridSize(bitmap.width);
    canvas.height = gridSize(bitmap.height);
    const context = canvas.getContext("2d");
    if (!context)
      throw new Error(i18n.global.t("promptTemplates.trial.invalidImage"));
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return {
      image: canvas.toDataURL("image/jpeg", 0.9),
      width: canvas.width,
      height: canvas.height,
      original: { width: bitmap.width, height: bitmap.height },
    };
  } finally {
    bitmap.close();
  }
}

/** Run the current draft and one inline sample against the saved model without writing data. */
export async function runPromptTemplateTrial(
  prompt: string,
  image: string,
  expectedModel?: string,
  canRun?: () => boolean,
  templatePreview = false,
): Promise<PromptTemplateTrial> {
  const t = (key: string) => i18n.global.t(`promptTemplates.trial.${key}`);
  if (!prompt.trim())
    throw new Error(i18n.global.t("promptTemplates.requiredPrompt"));
  if (!image.startsWith("data:image/jpeg;base64,") || image.length > 4_000_000)
    throw new Error(t("invalidImage"));
  const transport = import.meta.env.VITE_LLM_PREVIEW_API_BASE
    ? { baseURL: import.meta.env.VITE_LLM_PREVIEW_API_BASE }
    : expectedModel
      ? { baseURL: liveSearchRoot }
      : undefined;
  const { settings } = await loadRemoteState(transport);
  const config = settings.multimodal;
  if (config?.enabled !== true)
    throw new Error(i18n.global.t("llmImageForm.previewModelDisabled"));
  const endpoint = config.endpoint?.replace(/\/$/, "");
  const expected = new URL(`${liveSearchRoot}/multimodal`);
  const alternate = new URL(expected);
  alternate.port = "8443";
  if (
    !config.model?.trim() ||
    (endpoint !== expected.href && endpoint !== alternate.href)
  )
    throw new Error(i18n.global.t("llmImageForm.previewModelConfigInvalid"));
  // A workflow trial must use the selected model even if service settings changed.
  if (expectedModel && config.model !== expectedModel)
    throw new Error(i18n.global.t("opsWorkflows.platform.modelChanged"));
  // Do not send the prepared image or prompt after the batch account changed.
  if (canRun && !canRun())
    throw new Error(i18n.global.t("opsWorkflows.platform.writebackFailed"));

  // Template previews share a coordinate contract across all template types.
  const detectionGrid =
    templatePreview &&
    config.model.trim().toLowerCase() === "qwen4-35b-a3b-ud-iq4_xs"
      ? DEMO_DETECTION_GRID
      : undefined;
  const requestPrompt = detectionGrid
    ? `${prompt}\n\n如果本次任务要求输出目标框，bbox 或 bbox_2d 必须使用归一化坐标：横轴和纵轴分别从 0 到 ${detectionGrid}，顺序为 [xmin, ymin, xmax, ymax]。此坐标约定优先于正文对目标框的像素坐标要求。保留正文要求的输出结构、字段和属性。如果正文不要求目标框，请按原要求输出。`
    : prompt;
  const start = performance.now();
  const response = await remoteRequest<{
    model?: unknown;
    choices?: { finish_reason?: string; message?: { content?: unknown } }[];
  }>(
    "POST",
    "/multimodal/v1/chat/completions",
    {
      model: config.model,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: requestPrompt },
            { type: "image_url", image_url: { url: image } },
          ],
        },
      ],
      max_tokens: 4096,
    },
    { ...transport, timeout: 660000 },
  );
  const choice = response?.choices?.[0];
  const output = choice?.message?.content;
  if (choice?.finish_reason === "length") throw new Error(t("incomplete"));
  if (
    typeof response?.model !== "string" ||
    !response.model.trim() ||
    (expectedModel && response.model !== expectedModel) ||
    typeof output !== "string" ||
    !output.trim()
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return {
    output,
    model: response.model,
    elapsedMs: Math.round(performance.now() - start),
    ...(detectionGrid ? { detectionGrid } : {}),
  };
}
