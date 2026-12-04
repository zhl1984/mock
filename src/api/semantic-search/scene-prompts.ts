import { i18n } from "@/locales";
import { remoteRequest } from "./remote";

export const SCENE_PROMPT_MAX_LENGTH = 3800;
export interface MultimodalPromptTemplate {
  prompt: string;
  maxLength: number;
}

/** 保存前检查所有场景草稿，切换到其他场景不能绕过空内容校验。 */
export function validateScenePrompts(
  value: unknown,
): value is Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value).every(
    ([key, text]) =>
      /^[1-9][0-9]{0,14}$/.test(key) &&
      typeof text === "string" &&
      text.trim().length > 0 &&
      text.length <= SCENE_PROMPT_MAX_LENGTH,
  );
}

/** 从已部署服务读取当前默认提示词，不在前端复制后端模板或伪造模型配置。 */
export async function getMultimodalPromptTemplate(): Promise<MultimodalPromptTemplate> {
  const result = await remoteRequest<MultimodalPromptTemplate>(
    "GET",
    "/multimodal/prompt-template",
  );
  if (
    !result ||
    typeof result.prompt !== "string" ||
    !result.prompt.trim() ||
    result.prompt.length > SCENE_PROMPT_MAX_LENGTH ||
    result.maxLength !== SCENE_PROMPT_MAX_LENGTH
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return result;
}
