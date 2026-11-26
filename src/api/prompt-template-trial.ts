import { i18n } from "@/locales";
import {
  liveSearchRoot,
  loadRemoteState,
  remoteRequest,
} from "@/api/semantic-search/remote";

export interface PromptTemplateTrial {
  output: string;
  model: string;
  elapsedMs: number;
}

/** Match the scene annotation service's visual input grid to prevent a second resize. */
export async function preparePromptTrialImage(file: File): Promise<string> {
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
    return canvas.toDataURL("image/jpeg", 0.9);
  } finally {
    bitmap.close();
  }
}

/** Run the current draft and one inline sample against the saved model without writing data. */
export async function runPromptTemplateTrial(
  prompt: string,
  image: string,
): Promise<PromptTemplateTrial> {
  const t = (key: string) => i18n.global.t(`promptTemplates.trial.${key}`);
  if (!prompt.trim())
    throw new Error(i18n.global.t("promptTemplates.requiredPrompt"));
  if (Array.from(prompt).length > 4000) throw new Error(t("promptTooLong"));
  if (!image.startsWith("data:image/jpeg;base64,") || image.length > 4_000_000)
    throw new Error(t("invalidImage"));
  const transport = import.meta.env.VITE_LLM_PREVIEW_API_BASE
    ? { baseURL: import.meta.env.VITE_LLM_PREVIEW_API_BASE }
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
            { type: "text", text: prompt },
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
    typeof output !== "string" ||
    !output.trim()
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return {
    output,
    model: response.model,
    elapsedMs: Math.round(performance.now() - start),
  };
}
