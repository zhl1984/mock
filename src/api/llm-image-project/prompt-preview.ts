import http from "@/api/http";
import { generatePromptStructureWithMultimodal } from "./prompt-model-service";
import type { AxiosResponse } from "axios";
import { i18n } from "@/locales";
import { getLlmImageSystemConfig } from "./system-config";
import { isPromptStructurePreview } from "./prompt-preview-schema";
import type { PromptStructurePreview } from "./prompt-preview-types";
export type * from "./prompt-preview-types";

/** 错误结构只安全读取对象，不依赖网络错误一定含有响应。 */
function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** 后端可读消息优先于本地通用提示，空白或非字符串消息不直接展示。 */
function message(value: unknown): string | undefined {
  const text = record(value)?.message;
  return typeof text === "string" && text.trim() ? text : undefined;
}

/** 支持标准业务包装及其外层响应包装，始终先判断内层业务码。 */
function business(value: unknown): Record<string, unknown> | undefined {
  const outer = record(value),
    inner = record(outer?.data);
  return inner && Object.prototype.hasOwnProperty.call(inner, "code")
    ? inner
    : outer;
}

/** rejected响应优先读取最内层业务message，其次外层响应message。 */
function responseMessage(response: unknown): string | undefined {
  const outer = record(response),
    payload = record(outer?.data);
  return (
    message(record(payload?.data)) ||
    message(business(payload)) ||
    message(payload) ||
    message(outer)
  );
}

/**
 * 读取管理员配置的后台接口，请求后端模型生成任意提示词结构。
 * prompt仅判空，原文直接传输；不发送解析映射、密钥或前端追加指令。
 * 缺少接口、网络/业务失败或非法结构均明确失败，不回退片段解析或静态样例。
 */
export async function getLlmPromptStructurePreview(
  prompt: string,
): Promise<PromptStructurePreview> {
  const t = (key: string) => i18n.global.t(`llmImageForm.${key}`);
  if (!prompt.trim()) throw new Error(t("previewFailed"));
  let config: Awaited<ReturnType<typeof getLlmImageSystemConfig>>;
  try {
    config = await getLlmImageSystemConfig();
  } catch {
    throw new Error(t("previewUnavailable"));
  }
  // 没有独立结构服务时，复用项目已保存的多模态聊天接口；不回退本地解析。
  if (!config.promptStructureEndpoint)
    return generatePromptStructureWithMultimodal(prompt, config.version);

  let response: AxiosResponse<unknown>;
  try {
    response = await http.post<unknown>(
      config.promptStructureEndpoint,
      { prompt },
      { timeout: 660000, skipError: true },
    );
  } catch (error: unknown) {
    // 通用HTTP封装可能保留原始响应或只保留data，两种情况均安全读取。
    const failure = record(error);
    throw new Error(
      responseMessage(failure?.response) ||
        responseMessage(record(failure?.originalError)?.response) ||
        responseMessage({ data: failure?.data }) ||
        t("previewFailed"),
    );
  }
  const payload = record(response?.data),
    wrapper = business(payload);
  // 外层若也声明业务码，其失败不能被内层成功覆盖。
  if (
    payload &&
    Object.prototype.hasOwnProperty.call(payload, "code") &&
    payload.code !== "0" &&
    payload.code !== 0
  ) {
    throw new Error(message(wrapper) || message(payload) || t("previewFailed"));
  }
  // HTTP200或400均不能代表业务成功，false/空值也不能当作数值0。
  if (wrapper?.code !== "0" && wrapper?.code !== 0) {
    throw new Error(
      message(wrapper) ||
        message(payload) ||
        message(response) ||
        t("previewFailed"),
    );
  }
  if (!isPromptStructurePreview(wrapper.data))
    throw new Error(t("previewInvalidResponse"));
  return structuredClone(wrapper.data);
}
