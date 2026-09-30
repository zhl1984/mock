/** 工具栏可选择的工作模式；几何绘制能力按标注类型逐步接入。 */
export type ImageAnnotationTool =
  | "move"
  | "comment"
  | "rectangle"
  | "point"
  | "skeleton-point"
  | "line"
  | "ai-rectangle"
  | "polygon"
  | "cuboid";

/** 图像坐标以百分比保存，使图形可随画布缩放与平移同步变化。 */
export interface ImageAnnotationPoint {
  x: number;
  y: number;
}

/** 不同图元在画布上的渲染方式。 */
export type ImageAnnotationShape =
  | "rectangle"
  | "point"
  | "skeleton"
  | "line"
  | "polygon"
  | "cuboid";

/** 画布中一个标注对象的相对位置、图元和展示状态。 */
export interface ImageAnnotationResult {
  id: string;
  label: string;
  order: number;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  isAiSuggestion: boolean;
  shape?: ImageAnnotationShape;
  points?: ImageAnnotationPoint[];
  depthOffset?: ImageAnnotationPoint;
  isGlobalTag?: boolean;
  labelName?: string;
  customText1?: string;
  customText2?: string;
  customRadio?: string;
  customCheckboxes?: string[];
}

/** 标签批注在右侧批注页签中的展示字段。 */
export interface ImageAnnotationComment {
  id: string;
  order: number;
  labelName: string;
  reason: string;
  type: "must-fix" | "suggestion";
  resolved: boolean;
}

/** 用于顶部样本切换的静态样本摘要。 */
export interface AnnotationSample {
  id: string;
  name: string;
}
