import type {
  ProjectImageDesigner,
  ProjectReviewMode,
  ProjectWorkbenchBindings,
} from "./workbench-binding";

/** JSON只作为数据存取和审核，不允许执行其中的脚本或表达式。 */
export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };
/** 项目结果解析配置：对象属性路径相对每个目标，其余路径相对完整输出。 */
export interface LlmResultMapping {
  objectsPath: string;
  labelPath: string;
  geometryPath: string;
  attributesPath: string;
  tagsPath: string;
  captionPath: string;
  geometry: "rectangle" | "polygon" | "point" | "skeleton";
  coordinateFormat: "xyxy" | "xywh";
  coordinateSpace: "pixels" | "normalized";
}
/** 输入使用稳定样本身份；视频抽样帧额外保存来源和精确时间。 */
export interface LlmInputSample {
  id: string;
  name: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  sourceVideo?: string;
  timestamp?: number;
}
/** 模型输入像素与原图对应；原图与模型输入一致时默认使用完整尺寸。 */
export interface LlmImageConfig {
  /** 已发布工作流的身份和工作台路由，在项目创建时冻结。 */
  workflow?: {
    id: string;
    name: string;
    version: number;
    designer: ProjectImageDesigner;
    workbenches?: ProjectWorkbenchBindings;
  };
  /** 创建时冻结管理员模型与解析协议版本，历史项目可缺省。 */
  systemConfigVersion?: number;
  /** 模板引用和提交时名称；历史项目只有正文。 */
  promptTemplate?: { id: string; name: string; merchantId?: number | null };
  prompt: string;
  modelId: string;
  modelName: string;
  trialEnabled: boolean;
  trialCount: number;
  inputMode: "image" | "video";
  /** 历史配置兼容字段；新建项目不据此抽帧或筛选数据集已有帧。 */
  frameInterval: number;
  mapping: LlmResultMapping;
  samples: LlmInputSample[];
  levelCount: number;
  reviewPercent: number;
  /** 各级抽检比例保留方案原值；试标第一级另行全量覆盖。 */
  reviewPercents?: number[];
  templateMappings: Record<string, string>;
}
/** 统一对象坐标采用原图绝对像素；适配到现有2D时由工作台转换百分比。 */
export interface LlmMappedObject {
  id: string;
  label: string;
  mappedLabel?: string;
  bbox: [number, number, number, number];
  score: number | null;
  attributes: Record<string, JsonValue>;
  geometry: LlmResultMapping["geometry"];
  points?: Array<{ x: number; y: number }>;
}
/** 模型快照永不原位编辑；current及可视化结果共同形成待提交版本。 */
export interface LlmSampleResult {
  raw: JsonValue;
  current: JsonValue;
  objects: LlmMappedObject[];
  tags: Record<string, JsonValue>;
  caption: string;
  history: Array<{
    at: string;
    actor: string;
    before: JsonValue;
    after: JsonValue;
  }>;
}
/** 一个样本可生成失败；结果状态与本级人工审核分别记录。 */
export interface LlmTaskSample extends LlmInputSample {
  status: "waiting" | "generated" | "failed";
  result?: LlmSampleResult;
  error?: string;
}
/** 标注及多级质检共用成员快照，分别具有可路由的任务编号。 */
export interface LlmImageTask {
  id: string;
  annotationTaskId: string;
  reviewTaskIds: string[];
  name: string;
  isTrial: boolean;
  samples: LlmTaskSample[];
  generation: "waiting" | "running" | "ready" | "failed" | "paused";
  status: "waiting" | "review" | "rework" | "published";
  reviewLevel: number;
  completedLevels: number[];
  reviewedSampleIds: string[];
  rejectedSampleIds: string[];
  requiresInspection: boolean;
  rejectionReason?: string;
}
/** 整个项目的模型配置、任务和正式版本经单一业务快照保存。 */
export interface LlmImageProject {
  projectCode: string;
  projectName: string;
  datasetId: number;
  config: LlmImageConfig;
  configVersion: number;
  revision: number;
  tasks: LlmImageTask[];
  gateOpen: boolean;
  published: LlmPublishedResult[];
  /** 配置变化前冻结完整过程结果及审核记录，不因新运行而丢失旧任务。 */
  archivedRuns?: Array<{
    configVersion: number;
    config: LlmImageConfig;
    tasks: LlmImageTask[];
  }>;
  batchSize?: number;
  events: Array<{ at: string; message: string }>;
}
/** 工作台按任务编号解析标注/审核角色，拒绝用演示样本替代不存在的任务。 */
export interface LlmWorkbenchContext {
  project: LlmImageProject;
  task: LlmImageTask;
  sample: LlmTaskSample;
  designer: ProjectImageDesigner;
  mode: ProjectReviewMode | "rework";
  reviewLevel?: number;
  canEdit: boolean;
  reviewed: boolean;
}
/** 数据集只读取最终质检发布版本，不把过程结果当成正式标注。 */
export interface LlmPublishedResult {
  id: string;
  projectCode: string;
  projectName: string;
  datasetId: number;
  sampleId: string;
  version: number;
  publishedAt: string;
  sample: LlmInputSample;
  result: LlmSampleResult;
}
