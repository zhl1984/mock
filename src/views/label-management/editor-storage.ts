import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import type { LabelTemplateEditorData } from "./editor-model";

const STORAGE_PREFIX = "label-template-editor:";

/** 兼容旧版编辑快照，具体旧字段由编辑模型规范化。 */
export function isEditorData(value: unknown): value is LabelTemplateEditorData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<LabelTemplateEditorData>;
  return (
    typeof data.name === "string" &&
    Array.isArray(data.labels) &&
    Array.isArray(data.globalLabels)
  );
}

/** 列表名称与编辑器共用同一已保存快照，避免跨键提交部分成功。 */
export function readSavedLabelEditor(
  templateId: string,
): LabelTemplateEditorData | null {
  return readMockStorage(`${STORAGE_PREFIX}${templateId}`, isEditorData);
}

/** 单次原子写入名称与全部编辑内容；失败不改变原快照。 */
export function writeSavedLabelEditor(
  templateId: string,
  data: LabelTemplateEditorData,
): void {
  writeMockStorage(`${STORAGE_PREFIX}${templateId}`, data);
}
