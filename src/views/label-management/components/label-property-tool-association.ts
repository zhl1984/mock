import type {
  AnnotationTool,
  LabelPropertyToolAssociation,
} from "@/stores/label-tool";

// 弹窗为每个工具维护一行完整草稿，未勾选项也需要保留以稳定列表布局。
export type PropertyToolDraftItem = {
  toolValue: string;
  checked: boolean;
  toolPropertyCode?: string;
};

/** 判断已保存的工具属性是否仍属于当前工具定义。 */
function hasToolProperty(tool: AnnotationTool, code: string): boolean {
  return tool.properties.some((property) => property.code === code);
}

/** 按当前工具定义创建完整草稿，并忽略已经失效的历史关联。 */
export function createPropertyToolDraft(
  tools: readonly AnnotationTool[],
  saved: readonly LabelPropertyToolAssociation[],
): PropertyToolDraftItem[] {
  return tools.map((tool) => {
    const association = saved.find(
      (item) =>
        item.toolValue === tool.value &&
        hasToolProperty(tool, item.toolPropertyCode),
    );

    return {
      toolValue: tool.value,
      checked: Boolean(association),
      toolPropertyCode: association?.toolPropertyCode,
    };
  });
}

/** 更新指定工具的勾选状态；取消勾选时同步清空工具属性。 */
export function updatePropertyToolChecked(
  draft: readonly PropertyToolDraftItem[],
  toolValue: string,
  checked: boolean,
): PropertyToolDraftItem[] {
  return draft.map((item) =>
    item.toolValue === toolValue
      ? {
          ...item,
          checked,
          toolPropertyCode: checked ? item.toolPropertyCode : undefined,
        }
      : item,
  );
}

/** 更新指定工具行选择的工具属性，不直接修改弹窗现有草稿。 */
export function updatePropertyToolCode(
  draft: readonly PropertyToolDraftItem[],
  toolValue: string,
  toolPropertyCode: string | undefined,
): PropertyToolDraftItem[] {
  return draft.map((item) =>
    item.toolValue === toolValue ? { ...item, toolPropertyCode } : item,
  );
}

/** 将弹窗草稿规范化为可保存关联，并按工具定义顺序过滤无效记录。 */
export function normalizePropertyToolAssociations(
  tools: readonly AnnotationTool[],
  draft: readonly PropertyToolDraftItem[],
): LabelPropertyToolAssociation[] {
  return tools.flatMap((tool) => {
    const item = draft.find((draftItem) => draftItem.toolValue === tool.value);

    // 未勾选、未选择属性或属性已失效的行都不能形成有效关联。
    if (
      !item?.checked ||
      !item.toolPropertyCode ||
      !hasToolProperty(tool, item.toolPropertyCode)
    ) {
      return [];
    }

    return [
      {
        toolValue: tool.value,
        toolPropertyCode: item.toolPropertyCode,
      },
    ];
  });
}
