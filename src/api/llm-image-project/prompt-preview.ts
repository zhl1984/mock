import { previewLocalPrompt } from "@/mock/semantic-search/inference";
import { i18n } from "@/locales";
import { getLlmImageSystemConfig } from "./system-config";
import type { PromptStructurePreview } from "./prompt-preview-types";

export type * from "./prompt-preview-types";

/** 使用当前配置版本生成提示词结构的可复现本地预览。 */
export async function getLlmPromptStructurePreview(
  prompt: string,
): Promise<PromptStructurePreview> {
  if (!prompt.trim())
    throw new Error(i18n.global.t("llmImageForm.previewFailed"));
  const config = await getLlmImageSystemConfig().catch(() => {
    throw new Error(i18n.global.t("llmImageForm.previewUnavailable"));
  });
  return previewLocalPrompt(prompt, config.version);
}
