import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import type { LabelTemplateEditorData } from "./editor-model";
import { isLabelRuleBindings } from "./rule-bindings";
import { isSkeletonConfig } from "./skeleton-model";

const STORAGE_PREFIX = "label-template-editor:";

/** 兼容旧版编辑快照，具体旧字段由编辑模型规范化。 */
export function isEditorData(value: unknown): value is LabelTemplateEditorData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<LabelTemplateEditorData>;
  return (
    (data.editorKind === undefined || data.editorKind === "embodied") &&
    typeof data.name === "string" &&
    Array.isArray(data.labels) &&
    Array.isArray(data.globalLabels) &&
    (data.derivedLabels === undefined || Array.isArray(data.derivedLabels)) &&
    [...data.labels, ...data.globalLabels, ...(data.derivedLabels ?? [])].every(
      (item) => item?.skeleton === undefined || isSkeletonConfig(item.skeleton),
    ) &&
    (data.labelRuleBindings === undefined ||
      isLabelRuleBindings(data.labelRuleBindings))
  );
}

/** 列表名称与编辑器共用同一已保存快照，避免跨键提交部分成功。 */
export async function readSavedLabelEditor(
  templateId: string,
): Promise<LabelTemplateEditorData | null> {
  return readMockStorage(`${STORAGE_PREFIX}${templateId}`, isEditorData);
}

/** 单次原子写入名称与全部编辑内容；失败不改变原快照。 */
export async function writeSavedLabelEditor(
  templateId: string,
  data: LabelTemplateEditorData,
): Promise<void> {
  await writeMockStorage(`${STORAGE_PREFIX}${templateId}`, data);
}
