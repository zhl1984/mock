import type { AnnotationTool, LabelToolAssociation } from "@/stores/label-tool";

/** 按静态工具定义补齐关联属性，并恢复已保存的属性 ID。 */
export function createToolAssociationDraft(
  tools: readonly AnnotationTool[],
  saved: readonly LabelToolAssociation[],
): LabelToolAssociation[] {
  const selectedValues = new Set(saved.map((item) => item.toolValue));

  return tools
    .filter((tool) => selectedValues.has(tool.value))
    .map((tool) => {
      const savedAssociation = saved.find(
        (item) => item.toolValue === tool.value,
      );

      return {
        toolValue: tool.value,
        properties: tool.properties.map((property) => ({
          code: property.code,
          propertyId:
            savedAssociation?.properties.find(
              (item) => item.code === property.code,
            )?.propertyId ?? null,
        })),
      };
    });
}

/** 根据最新多选值增删工具，同时保留仍选工具的现有属性映射。 */
export function syncSelectedToolAssociations(
  tools: readonly AnnotationTool[],
  current: readonly LabelToolAssociation[],
  selectedValues: readonly string[],
): LabelToolAssociation[] {
  const selected = new Set(selectedValues);
  const selectedTools = tools.filter((tool) => selected.has(tool.value));

  return createToolAssociationDraft(selectedTools, [
    ...current,
    ...selectedTools
      .filter((tool) => !current.some((item) => item.toolValue === tool.value))
      .map((tool) => ({
        toolValue: tool.value,
        properties: tool.properties.map((property) => ({
          code: property.code,
          propertyId: null,
        })),
      })),
  ]);
}
