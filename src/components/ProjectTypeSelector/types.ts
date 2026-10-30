/** DmProjectTypeSelector 的页签（项目类型分类）数据结构；字段与 API 层项目类型模型保持一致。 */
export interface ProjectTypeSelectorCategory {
  /** 分类编码（如 IMAGE），组件内作为页签标识，需在传入数据内唯一。 */
  categoryCode: string;
  /** 分类名称（如「图像」），组件内作为页签文案。 */
  categoryName: string;
  /** 分类下的选项卡片。 */
  options: ProjectTypeSelectorOption[];
}

/** DmProjectTypeSelector 的选项卡片数据结构。 */
export interface ProjectTypeSelectorOption {
  /** 卡片 id，选中后通过 v-model 输出，需在全部页签间唯一。 */
  id: number;
  /** 类型编码（如 IMAGE_2D），组件内用于匹配展示图标，无匹配时使用兜底图标。 */
  typeCode: string;
  /** 类型名称（如「2D图像」），卡片标题。 */
  typeName: string;
  /** 类型描述，卡片说明文案。 */
  description: string;
  /** 可用状态：DISABLED 的卡片置灰展示且不可点击、不可选中（API 层保证为两值之一）。 */
  status: "ENABLED" | "DISABLED";
}
