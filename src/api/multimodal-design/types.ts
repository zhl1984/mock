/** 设计预研契约：不代表生产模型协议，样本与结果仅用于本地交互验收。 */
export type InputMode = "image" | "frames" | "clips";
export type ToolKind = "rectangle" | "polygon" | "point" | "skeleton";
export type FieldKind = "text" | "number" | "enum";
/** 独立语义字段；名称用于显式映射，类型不会从展示文案推断。 */
export interface SchemaField {
  id: string;
  name: string;
  type: FieldKind;
  required: boolean;
  options: string;
}
/** 独立空间类别；属性暂为声明字符串，不代表已支持属性结构转换。 */
export interface ObjectCategory {
  id: string;
  name: string;
  attributes: string;
}
/** 设计能力清单，生产能力仍需真实服务验证。 */
export interface ModelOption {
  id: string;
  name: string;
  modes: InputMode[];
  tools: ToolKind[];
  tracking: boolean;
  maxFrames: number;
}
/** 固定来源版本；published只说明来源审核通过，新任务仍需重新审核。 */
export interface SourceResult {
  id: string;
  name: string;
  project: string;
  version: number;
  status: "published" | "pending";
  kind: "traditional" | "multimodal";
  aligned: boolean;
  fields: string[];
  samples?: DesignSample[];
  inputMode?: InputMode;
}
/** 显式字段或类别换名；字符串属性与工具转换必须报告不支持。 */
export interface MappingEntry {
  source: string;
  target: string;
}
/** 每次配置变更独立定版，已有任务继续使用冻结快照。 */
export interface DesignConfig {
  projectName: string;
  datasetId: string;
  inputMode: InputMode;
  batchSize: number;
  frameInterval: number;
  clipDuration: number;
  modelId: string;
  prompt: string;
  outputFormat: "text" | "structured";
  fields: SchemaField[];
  categories: ObjectCategory[];
  tools: ToolKind[];
  skeletonPoints: string;
  skeletonEdges: string;
  inheritSourceId: string;
  referenceSourceId: string;
  mappings: MappingEntry[];
  reviewLevels: number;
  owner: string;
  annotator: string;
  reviewers: string[];
}
/** 固定画布坐标对象；trackId只在同一视频片段内解释。 */
export interface AnnotationObject {
  id: string;
  trackId: string;
  category: string;
  tool: ToolKind;
  points: [number, number][];
  attributes: string;
  inherited: boolean;
}
/** 一次实际送入设计模拟管线的素材及其组合结果，不代表未采样帧。 */
export interface DesignSample {
  id: string;
  name: string;
  videoId: string;
  clipId: string;
  time: number;
  image: string;
  status: "pending" | "success" | "failed";
  error: string;
  semantic: string;
  originalSemantic: string;
  objects: AnnotationObject[];
  /** 素材版本与片段边界参与精确继承；旧快照可以缺省。 */
  mediaVersion?: string;
  clipStart?: number;
  clipEnd?: number;
  /** 首次生成的不可变组合结果，人工编辑及重试不得覆盖。 */
  original?: ResultSnapshot;
}
/** 只保存结果内容，避免原始快照递归包含样本身份或其他快照。 */
export interface ResultSnapshot {
  semantic: string;
  objects: AnnotationObject[];
}
/** 配置指纹与真实mock输出绑定；确认不能绕过输出结果校验。 */
export interface Trial {
  fingerprint: string;
  confirmed: boolean;
  issues: string[];
  semantic: string;
  /** 使用正式mock管线生成的代表样本，供现有界面渐进接入预览。 */
  samples?: DesignSample[];
}
export type BatchStatus =
  | "ready"
  | "running"
  | "stopped"
  | "generated"
  | "review"
  | "rework"
  | "published";
/** 一组整批审核成员，视频包含同一原视频的全部选定片段。 */
export interface DesignBatch {
  id: string;
  name: string;
  configVersion: number;
  config: DesignConfig;
  status: BatchStatus;
  reviewLevel: number;
  samples: DesignSample[];
  rejection: string;
}
/** 最后一级通过后的结果版本，不随未来配置或修订变化。 */
export interface PublishedResult {
  id: string;
  batchId: string;
  project: string;
  configVersion: number;
  version: number;
  publishedAt: string;
  config: DesignConfig;
  samples: DesignSample[];
  /** 发布时固定含最后一级结论的审核与修订事实。 */
  history?: HistoryEntry[];
}
/** 每个被修改样本各自保存原值和新值，跨帧范围可追溯。 */
export interface SampleChange {
  sampleId: string;
  before: DesignSample;
  after: DesignSample;
}
/** 记录操作事实及每个样本的修订内容，发布后固定保存。 */
export interface HistoryEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  batchId: string;
  /** 旧记录兼容缺省；新增审核和编辑记录填写实际上下文。 */
  reviewLevel?: number;
  reason?: string;
  configVersion?: number;
  scope?: "frame" | "range" | "clip";
  range?: [number, number];
  changes?: SampleChange[];
}
/** mock-storage整份CAS快照；revision不能代替结果版本。 */
export interface DesignState {
  schema: 1;
  revision: number;
  configVersion: number;
  config: DesignConfig;
  trial: Trial | null;
  models: ModelOption[];
  sources: SourceResult[];
  batches: DesignBatch[];
  published: PublishedResult[];
  history: HistoryEntry[];
  sampleSets: Record<InputMode, DesignSample[]>;
}
export type DesignAction =
  | { type: "save-config"; config: DesignConfig }
  | { type: "trial" }
  | { type: "confirm-trial" }
  | { type: "create-batch" }
  | { type: "advance"; batchId: string }
  | {
      type: "run" | "stop" | "resume" | "retry" | "submit-review" | "approve";
      batchId: string;
    }
  | { type: "simulate-failure"; batchId: string; sampleId: string }
  | { type: "reject"; batchId: string; reason: string }
  | {
      type: "edit-sample";
      batchId: string;
      sample: DesignSample;
      scope: "frame" | "range" | "clip";
      range: [number, number];
    };
