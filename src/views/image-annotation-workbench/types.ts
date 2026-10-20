/** 工具栏可选择的工作模式；几何绘制能力按标注类型逐步接入。 */
export type ImageAnnotationTool =
  | "move"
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

/** 当前帧几何编辑与对象级属性更新分开，避免坐标同步到其他帧。 */
export type ImageAnnotationGeometry = Pick<
  ImageAnnotationResult,
  "x" | "y" | "width" | "height" | "points" | "depthOffset"
>;

/** 质检批注在右侧批注页签中的展示字段。 */
export interface ImageAnnotationComment {
  id: string;
  order: number;
  labelName: string;
  reason: string;
  type: "must-fix" | "suggestion";
}

/** 用于顶部样本切换的静态样本摘要。 */
export interface AnnotationSample {
  id: string;
  name: string;
}

/** 每个对象的手工帧与插值帧分开保存，避免插帧覆盖人工关键帧。 */
export interface AnnotationTrack {
  id: string;
  keyframes: Record<number, ImageAnnotationResult>;
  interpolated: Record<number, ImageAnnotationResult>;
}

/** 同一对象的全部有效帧中心点，仅用于运动轨迹展示。 */
export interface AnnotationMotionPath {
  id: string;
  points: Array<ImageAnnotationPoint & { frame: number }>;
}

/** 样本会话中的跨帧标注，包含不随帧变化的全局标签。 */
export interface AnnotationSequence {
  tracks: AnnotationTrack[];
  globals: ImageAnnotationResult[];
}

/** 原型帧资源的场景偏移；正式接口接入时替换为图像资源。 */
export interface AnnotationFrameResource {
  sampleId: string;
  frame: number;
  sceneOffset: number;
}
