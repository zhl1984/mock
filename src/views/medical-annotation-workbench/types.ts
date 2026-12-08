import type {
  ImageAnnotationComment,
  ImageAnnotationPoint,
  ImageAnnotationResult,
} from "@/views/image-annotation-workbench/types";

export type MedicalMeasurementTool =
  | "length"
  | "bidirectional"
  | "annotation"
  | "ellipse"
  | "rectangle"
  | "circle"
  | "freehand"
  | "spline"
  | "livewire";

/** 测量控制点以图像百分比保存，单位和统计在视图层根据实际资源计算。 */
export interface MedicalMeasurement {
  tool: MedicalMeasurementTool;
  points: ImageAnnotationPoint[];
  text?: string;
  /** 用户调整后的文字基线起点（影像百分比）；旧记录缺省时自动布局。 */
  labelPosition?: ImageAnnotationPoint;
}

/** 复用2D百分比几何；矩形归属CT层，全局属性用零层号且不投影。 */
export interface MedicalAnnotation
  extends ImageAnnotationResult,
    MedicalNoduleAttributes {
  slice: number;
  /** 只用于读取旧版快照，加载后迁移至独立测量集合；禁止新增此类对象。 */
  measurement?: MedicalMeasurement;
}

export const medicalLobes = [
  "rightUpper",
  "rightMiddle",
  "rightLower",
  "leftUpper",
  "leftLower",
] as const;
export const medicalImagingSigns = [
  "lobulation",
  "longSpiculation",
  "shortSpiculation",
] as const;

export interface MedicalNoduleAttributes {
  meanCtValue?: number | null;
  lungLobe?: (typeof medicalLobes)[number] | null;
  imagingSigns?: (typeof medicalImagingSigns)[number][];
}

/** 测量辅助图形独立于标注对象，没有对象标签、序号或属性卡片。 */
export interface MedicalMeasurementEntry {
  id: string;
  /** 已保存的旧版测量可能没有所属对象。 */
  annotationId?: string;
  slice: number;
  visible: boolean;
  measurement: MedicalMeasurement;
}

/** 原型按样本独立保存，提交状态只代表本样本模拟完成。 */
export interface MedicalSnapshot {
  annotations: MedicalAnnotation[];
  measurements?: MedicalMeasurementEntry[];
  status: "saved" | "submitted";
  reviewDecision?: "pass" | "reject";
  comments?: ImageAnnotationComment[];
}

export interface MedicalContext {
  projectId: string;
  taskId: string;
  itemId: string;
}
