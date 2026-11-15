/** 新版项目详情总览卡片内单个字段的展示模型。 */
export interface OverviewSectionItem {
  /** 字段稳定标识，用于 v-for 渲染 key。 */
  key: string;
  /** 已国际化的字段标签文案。 */
  label: string;
  /** 普通文本值；开关类字段不提供该值。 */
  text?: string;
  /** 开关类字段取值；非 undefined 时渲染为「已开启/未开启」状态标签。 */
  enabled?: boolean;
  /** 追加在文本值后的次要说明，例如「匹配模型标签：是」。 */
  note?: string;
}
