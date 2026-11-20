import type { LabelDisplaySelection, LabelDisplayField } from "./labelDisplay";
import { DEFAULT_COMMON_LABEL_FIELDS } from "./labelDisplay";

/** 仅控制视图，不写入标注几何和样本业务快照。 */
export interface AnnotationDisplaySettings {
  imageSmoothing: boolean;
  brightness: number;
  contrast: number;
  opacity: number;
  borderWidth: number;
  onlySelected?: boolean;
  /** 总显隐只屏蔽展示和命中，不覆盖对象自身的可见性。 */
  showAnnotations?: boolean;
  labelFields?: LabelDisplaySelection;
  showAttributeNames?: boolean;
  commonLabelFields?: LabelDisplayField[];
}

/** 每个工作台独立初始化；切帧和切样本不重置当前显示偏好。 */
export function createAnnotationDisplaySettings(): AnnotationDisplaySettings {
  return {
    imageSmoothing: true,
    brightness: 0,
    contrast: 0,
    opacity: 0,
    borderWidth: 1,
    onlySelected: false,
    showAnnotations: true,
    showAttributeNames: false,
    commonLabelFields: [...DEFAULT_COMMON_LABEL_FIELDS],
  };
}
