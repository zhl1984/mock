import { ScenarioDesignerCode } from "@/constants/scenario";

export type EditorTabKey =
  | "actionSegments"
  | "labels"
  | "globalLabels"
  | "models";

/**
 * 详情 typeCode 对应接口 dataTypeCode，用它切换具身页签与文案。
 * 只认具身智能设计器编码，不根据 dataTypeId 推断。
 */
export function isEmbodiedIntelligenceScene(
  typeCode: string | undefined,
): boolean {
  return typeCode === ScenarioDesignerCode.EmbodiedIntelligence;
}

/**
 * 具身场景把操作片段放在第一项并隐藏模型标签。
 * 其他场景保持自定义、全局、模型的原顺序。
 */
export function editorTabKeys(embodied: boolean): EditorTabKey[] {
  return embodied
    ? ["actionSegments", "labels", "globalLabels"]
    : ["labels", "globalLabels", "models"];
}

/** 操作片段与全局标签一样不编辑工具和颜色。 */
export function isPlainLabelTab(tab: EditorTabKey): boolean {
  return tab === "globalLabels" || tab === "actionSegments";
}

/** 页签标题随场景切换，键值仍对应同一套草稿分组。 */
export function editorTabLabelKey(
  embodied: boolean,
  tab: EditorTabKey,
): string {
  if (!embodied) {
    if (tab === "globalLabels") return "labelTemplate.editor.globalLabels";
    if (tab === "models") return "labelTemplate.editor.modelLabels";
    return "labelTemplate.editor.labels";
  }
  if (tab === "actionSegments")
    return "labelTemplate.editor.embodied.actionSegment.tab";
  if (tab === "globalLabels")
    return "labelTemplate.editor.embodied.semantic.tab";
  return "labelTemplate.editor.embodied.object.tab";
}

export interface EditorSectionCopyKeys {
  group: string;
  add: string;
  hint: string;
  basic: string;
  name: string;
  tool: string;
  selectTool: string;
  color: string;
  attributes: string;
  attributeHint: string;
}

/**
 * 具身场景按当前页签返回文案键；工具和颜色只在画面对象使用。
 * 其他场景继续使用原标签组、基本信息和属性文案。
 */
export function editorSectionCopyKeys(
  embodied: boolean,
  tab: EditorTabKey,
): EditorSectionCopyKeys {
  if (!embodied) {
    const plain = tab === "globalLabels";
    return {
      group: "labelTemplate.editor.labelGroup",
      add: "labelTemplate.editor.addLabel",
      hint: plain
        ? "labelTemplate.editor.globalHint"
        : "labelTemplate.editor.labelHint",
      basic: "labelTemplate.editor.basicInfo",
      name: "labelTemplate.editor.labelName",
      tool: "labelTemplate.editor.tool",
      selectTool: "labelTemplate.editor.selectTool",
      color: "labelTemplate.editor.color",
      attributes: "labelTemplate.editor.property.title",
      attributeHint: "labelTemplate.editor.property.description",
    };
  }
  const section =
    tab === "actionSegments"
      ? "actionSegment"
      : tab === "globalLabels"
        ? "semantic"
        : "object";
  const base = `labelTemplate.editor.embodied.${section}`;
  // 操作片段和整段语义不展示工具、颜色，缺省键只为类型完整。
  return {
    group: `${base}.group`,
    add: `${base}.add`,
    hint: `${base}.hint`,
    basic: `${base}.basic`,
    name: `${base}.name`,
    tool: section === "object" ? `${base}.tool` : "labelTemplate.editor.tool",
    selectTool:
      section === "object"
        ? `${base}.selectTool`
        : "labelTemplate.editor.selectTool",
    color:
      section === "object" ? `${base}.color` : "labelTemplate.editor.color",
    attributes: `${base}.attributes`,
    attributeHint: `${base}.attributeHint`,
  };
}
