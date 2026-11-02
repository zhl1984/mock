import type {
  ScenarioIframeGlobalLabelAttribute,
  ScenarioIframeLabelConfig,
} from "@/views/scenario-iframe/api";

/** 仅 2D 标签面板消费的初始化快照，不改变公共面板和 SDK 协议。 */
export interface TwoDLabelPanelData {
  taskId: string | number;
  itemId: string | number;
  labelConfig: ScenarioIframeLabelConfig;
  globalLabelAttributes: ScenarioIframeGlobalLabelAttribute[];
}

export const TWO_D_PANEL_INITIALIZE = "LABEL_PANEL_INITIALIZE";
export const TWO_D_PANEL_DATA = "LABEL_PANEL_DATA";
export const TWO_D_PANEL_LOAD_TIMEOUT = 10_000;

/** 入站消息先收窄对象，避免 null、数组或其他载荷触发读取异常。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 校验适配层实际读取的标签与属性字段，空属性数组同样有效。 */
function isLabel(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.labelId === "number" &&
    typeof value.labelName === "string" &&
    Array.isArray(value.attributes) &&
    value.attributes.every(
      (attribute: unknown) =>
        isRecord(attribute) &&
        typeof attribute.attributeId === "number" &&
        typeof attribute.attributeName === "string" &&
        (attribute.sortOrder === null ||
          typeof attribute.sortOrder === "number"),
    )
  );
}

/** 校验消息身份和展示所需结构；业务结果 ID 缺省或为空时保留原语义。 */
export function isTwoDLabelPanelData(
  value: unknown,
): value is TwoDLabelPanelData {
  if (!isRecord(value) || !isRecord(value.labelConfig)) return false;
  const config = value.labelConfig;
  return (
    [value.taskId, value.itemId].every(
      (id) => typeof id === "string" || typeof id === "number",
    ) &&
    String(config.taskId) === String(value.taskId) &&
    Array.isArray(config.labels) &&
    config.labels.every(isLabel) &&
    Array.isArray(config.globalLabels) &&
    config.globalLabels.every(isLabel) &&
    Array.isArray(value.globalLabelAttributes) &&
    value.globalLabelAttributes.every(
      (attribute: unknown) =>
        isRecord(attribute) &&
        typeof attribute.labelId === "number" &&
        typeof attribute.name === "string" &&
        (attribute.id == null || typeof attribute.id === "number") &&
        (attribute.labelAttributes == null ||
          isRecord(attribute.labelAttributes)),
    )
  );
}

/** 诊断只返回字段路径，避免在日志中暴露完整配置或标注属性。 */
export function getTwoDLabelPanelDataError(value: unknown): string {
  if (!isRecord(value)) return "payload";
  if (!isRecord(value.labelConfig)) return "labelConfig";
  const config = value.labelConfig;
  if (String(config.taskId) !== String(value.taskId))
    return "labelConfig.taskId";
  for (const key of ["labels", "globalLabels"]) {
    const labels = config[key];
    if (!Array.isArray(labels)) return `labelConfig.${key}`;
    const index = labels.findIndex((label: unknown) => !isLabel(label));
    if (index >= 0)
      return `labelConfig.${key}[${index}] (labelId, labelName, attributes)`;
  }
  return "globalLabelAttributes (labelId, name, id, labelAttributes)";
}
