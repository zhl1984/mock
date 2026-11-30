import type { JsonValue } from "./types";

/** 后端待确认契约：字段名和类型由模型返回，不预置任何业务结构。 */
export interface PromptPreviewField {
  name: string;
  path?: string;
  type: string;
  required?: boolean;
  description?: string;
  enumValues?: JsonValue[];
  example?: JsonValue;
  children?: PromptPreviewField[];
}
export interface PromptPreviewSection {
  title: string;
  path?: string;
  description?: string;
  fields: PromptPreviewField[];
}
/** 语义问题原样展示，不按已知问题码过滤，也不构成创建门槛。 */
export interface PromptPreviewIssue {
  severity: "warning" | "error";
  message: string;
  path?: string;
}
export interface PromptStructurePreview {
  source: "model";
  systemConfigVersion: number;
  outputType: "object" | "array" | "text" | "unknown";
  sections: PromptPreviewSection[];
  rules: string[];
  issues: PromptPreviewIssue[];
}
