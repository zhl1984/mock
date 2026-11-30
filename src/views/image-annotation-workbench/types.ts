import type {
  ImageAnnotationEnvironmentAttributes,
  ImageAnnotationRoadAttributes,
  ImageAnnotationHelmet,
  ImageAnnotationMask,
  ImageAnnotationOcclusion,
  ImageAnnotationOpenDoor,
} from "./annotationAttributes";

/** 工具栏可选择的工作模式；几何绘制能力按标注类型逐步接入。 */
export type ImageAnnotationTool =
  | "move"
  | "rectangle"
  | "point"
  | "skeleton-point"
  | "line"
  | "ai-rectangle"
  | "polygon"
  | "mask"
  | "cuboid";

export type AnnotationToolLabels = Record<
  "rectangle" | "line" | "polygon",
  readonly { label: string; color: string }[]
>;

/** Mask 次级工具；与佩戴口罩属性的 Mask 类型分别命名。 */
export type MaskTool = "brush" | "eraser" | "wand";

/** 稀疏像素游程：[起始索引, 长度, ...]，索引按整张工作图像逐行计算。 */
export interface AnnotationMaskData {
  width: number;
  height: number;
  runs: number[];
}

/** 图像坐标以百分比保存，使图形可随画布缩放与平移同步变化。 */
export interface ImageAnnotationPoint {
  x: number;
  y: number;
}

/** 骨骼实例保留创建时的模板快照，模板后续修改不影响既有对象。 */
export interface AnnotationSkeleton {
  labelId: string;
  color: string;
  points: Array<{ id: string; name: string; color: string }>;
  edges: Array<{ id: string; startId: string; endId: string; color: string }>;
}
export type SkeletonDrawingMethod = "point-by-point" | "whole";

/** 点的语义状态独立于坐标和整个对象的可见性；旧数据默认可见。 */
export type SkeletonPointState = "predicted" | "occluded" | "visible";

/** 不同图元在画布上的渲染方式。 */
export type ImageAnnotationShape =
  | "rectangle"
  | "point"
  | "skeleton"
  | "line"
  | "polygon"
  | "mask"
  | "cuboid";

/** 画布中一个标注对象的相对位置、图元和展示状态。 */
export interface ImageAnnotationResult
  extends Partial<ImageAnnotationEnvironmentAttributes>,
    Partial<ImageAnnotationRoadAttributes> {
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
  /** 立体框依次保存两面各四点（左上、右上、右下、左下），允许尺寸不同。 */
  points?: ImageAnnotationPoint[];
  skeleton?: AnnotationSkeleton;
  /** 按模板点ID保存当前帧状态，缺失项按visible显示。 */
  skeletonPointStates?: Record<string, SkeletonPointState>;
  mask?: AnnotationMaskData;
  depthOffset?: ImageAnnotationPoint;
  isGlobalTag?: boolean;
  labelName?: string;
  customText1?: string;
  customText2?: string;
  customRadio?: string;
  customCheckboxes?: string[];
  occlusion?: ImageAnnotationOcclusion;
  licensePlate?: string;
  openDoors?: ImageAnnotationOpenDoor[];
  wearsMask?: ImageAnnotationMask;
  wearsHelmet?: ImageAnnotationHelmet;
}

/** 当前帧几何编辑与对象级属性更新分开，避免坐标同步到其他帧。 */
export type ImageAnnotationGeometry = Pick<
  ImageAnnotationResult,
  "x" | "y" | "width" | "height" | "points" | "depthOffset" | "mask"
>;

/** 同一次审核共享元数据，以独立 ID 区分同日、同审核人的多次审核。 */
export interface ImageAnnotationReview {
  id: string;
  createdAt: string;
  reviewer: string;
}

/** 保留扁平批注兼容旧文件，新增审核元数据用于卡片分组。 */
export interface ImageAnnotationComment {
  id: string;
  order: number;
  labelName: string;
  reason: string;
  type: "must-fix" | "suggestion";
  review?: ImageAnnotationReview;
}

/** 用于顶部样本切换的静态样本摘要。 */
export interface AnnotationSample {
  id: string;
  name: string;
  imageUrl: string;
  imageName: string;
  imageWidth: number;
  imageHeight: number;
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

/** 已加载的样本图片资源；可选字段兼容旧场景原型和测试资源。 */
export interface AnnotationFrameResource {
  sampleId: string;
  frame: number;
  sceneOffset: number;
  imageUrl?: string;
  imageName?: string;
  imageWidth?: number;
  imageHeight?: number;
}
