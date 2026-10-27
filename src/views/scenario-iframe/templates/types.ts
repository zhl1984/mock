/** 公共模板可识别的稳定标识类型，不限定具体工作台的主键来源。 */
export type ScenarioTemplateItemId = string | number;

/** 标签模板只消费渲染和标签级显隐所需的最小展示字段。 */
export interface ScenarioLabelFormItem {
  id: ScenarioTemplateItemId;
  label: string;
  objectCount?: number;
  visible?: boolean;
}

/**
 * 对象模板只消费选择、质检入口和显隐所需的最小展示字段。
 * 序号、来源标记等平台字段由调用方通过作用域插槽自行渲染，不进入公共模型。
 */
export interface ScenarioObjectFormItem {
  id: ScenarioTemplateItemId;
  label: string;
  visible?: boolean;
}
