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
  | "straight-line"
  | "derived-object"
  | "ai-rectangle"
  | "polygon"
  | "mask"
  | "cuboid";

type AnnotationLabelOptions = readonly { label: string; color: string }[];

export type AnnotationToolLabels = Record<
  "rectangle" | "line" | "polygon",
  AnnotationLabelOptions
> &
  Partial<Record<"straight-line" | "derived-object", AnnotationLabelOptions>>;

/** 由项目按标签配置的必填枚举属性。 */
export interface AnnotationChoiceField {
  key: string;
  label: string;
  options: readonly string[];
  defaultToFirst?: boolean;
  multiple?: boolean;
  scope?: "subLine";
}

export type AnnotationChoiceValue = string | string[];

/** 每段终点为原折线的顶点索引，末段终点为整条折线的末点。 */
export interface AnnotationSubLine {
  endIndex: number;
  choiceAttributes: Record<string, AnnotationChoiceValue>;
}

export type AnnotationChoiceFields = Readonly<
  Partial<Record<string, readonly AnnotationChoiceField[]>>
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
  /** 车道线矩形的顺时针角度，以及归一化到未旋转框内的关键点。 */
  rotation?: number;
  rectangleKeypoints?: ImageAnnotationPoint[];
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
  choiceAttributes?: Record<string, AnnotationChoiceValue>;
  subLines?: AnnotationSubLine[];
  /** 生成中心线时保存基线的选择顺序和底图宽高比。 */
  centerLineSource?: {
    boundaryIds: [string, string];
    imageAspectRatio: number;
    ranges?: [AnnotationLineRange, AnnotationLineRange];
  };
  singleCenterLineSource?: {
    boundaryId: string;
    imageWidth: number;
    imageHeight: number;
    side: "left" | "right";
    distance: number;
    range?: AnnotationLineRange;
  };
  /** 引导线的四个 points 为三次贝塞尔控制点，来源按行驶顺序保存。 */
  guideLineSource?: {
    boundaryIds: [string, string];
    imageAspectRatio: number;
    /** 两个手柄相对自动长度的倍率，重算时沿更新后的中心线切线应用。 */
    handleScales?: [number, number];
  };
  customCheckboxes?: string[];
  occlusion?: ImageAnnotationOcclusion;
  licensePlate?: string;
  openDoors?: ImageAnnotationOpenDoor[];
  wearsMask?: ImageAnnotationMask;
  wearsHelmet?: ImageAnnotationHelmet;
}

/** 两端以沿基线方向的归一化弧长表示。 */
export type AnnotationLineRange = [number, number];

/** 当前帧几何编辑与对象级属性更新分开，避免坐标同步到其他帧。 */
export type ImageAnnotationGeometry = Pick<
  ImageAnnotationResult,
  | "x"
  | "y"
  | "width"
  | "height"
  | "points"
  | "depthOffset"
  | "mask"
  | "subLines"
  | "choiceAttributes"
  | "guideLineSource"
  | "rotation"
  | "rectangleKeypoints"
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
  /** 画布点位以相对底图的百分比保存，允许落在底图外的画布留白。 */
  point?: ImageAnnotationPoint;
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
