import { runLocalPromptTrial } from "@/mock/semantic-search/inference";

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
  return runLocalPromptTrial(prompt, image);
}
