/** 本地测试导入阶段；文件传输完成不等于数据集入库或向量完成。 */
export type SearchImportStage =
  | "uploading"
  | "importing"
  | "uncertain"
  | "confirmed";

/** 检索服务业务模型，与平台原有数据集接口隔离。 */
export interface SearchDataset {
  id: number;
  name: string;
  description: string;
  sceneIds: number[];
  autoVector: boolean;
  sampleIds: string[];
  vectorIds: string[];
  vectorState: "none" | "ready" | "partial" | "running";
  source: "example" | "browser" | "storage" | "selection";
  createdAt: string;
  imported: number;
  failed: number;
  inherited: Record<string, string>;
  templateId?: string;
  errors?: { sampleId?: string; name?: string; reason: string }[];
}
/** 原图为本地复制的公开样例；关键词和相似度只是可交互设计数据。 */
export interface SearchImage {
  id: string;
  hash: string;
  name: string;
  url: string;
  /** 服务端对象存储中的真实路径；历史记录可能未提供。 */
  objectKey?: string;
  width: number;
  height: number;
  keywords: string[];
  nearGroup: string;
}
export interface AnnotationSource {
  id: string;
  sampleId: string;
  projectId: string;
  projectName: string;
  templateId: string;
  status: "passed" | "pending";
  compatible: boolean;
  labels: { category: string; box: number[] }[];
}
export interface SearchQuery {
  sceneId: number;
  datasetIds: number[];
  text: string;
  threshold: number;
  /** 兼容旧快照字段；新页面召回不再由此截断。 */
  limit?: 20 | 50 | 100;
  suppress: boolean;
  candidate: "all" | "in" | "out";
}
export interface SearchHit {
  sampleId: string;
  score: number;
  datasetIds: number[];
}
/** 快照固定成员，之后的入池和索引更新不重写原检索。 */
export interface SearchSnapshot {
  id: string;
  userId: string;
  createdAt: string;
  query: SearchQuery;
  hits: SearchHit[];
  matched: number;
  suppressed: number;
  modelVersion: string;
  rerank?: RerankTask;
}
export interface Candidate {
  sampleId: string;
  addedAt: string;
  contexts: {
    searchId: string;
    query: string;
    sceneId: number;
    score: number;
    datasetIds: number[];
    threshold: number;
    rerankScore?: number;
    rerankModel?: string;
    rerankRevision?: string;
    rerankThreshold?: number | null;
  }[];
  generatedIds: number[];
}
export interface SearchSettings {
  endpoint: string;
  model: string;
  /** Optional model management fields, separate from inference configuration. */
  modelDetails?: Record<string, { designers: string[]; description: string }>;
  /** 旧配置未设置时保持图文向量开启。 */
  vectorEnabled?: boolean;
  /** 独立生成服务；旧配置未包含此字段时由前端使用默认配置。 */
  generation?: GenerationSettings;
  /** 独立多模态图文模型，不替换推荐服务。 */
  multimodal?: MultimodalSettings;
  /** 独立重排服务；旧配置缺失时仅补齐关闭的表单草稿。 */
  reranker?: RerankerSettings;
  threshold: number;
  historyDays: number;
  /** 旧配置默认不去重，未勾选图片时默认重排前 50 张。 */
  suppress?: boolean;
  rerankLimit?: 20 | 50 | 100;
  connections: {
    id: string;
    name: string;
    endpoint: string;
    bucket: string;
    prefix: string;
    enabled: boolean;
  }[];
}
/** 生成推荐词的服务配置，与图文向量模型独立保存。 */
export interface GenerationSettings {
  enabled: boolean;
  endpoint: string;
  model: string;
}
/** 多模态视觉问答服务配置，旧服务器可缺失。 */
export interface MultimodalSettings {
  enabled: boolean;
  endpoint: string;
  model: string;
  /** 按稳定场景ID保存独立提示词；缺省场景沿用服务默认模板。 */
  scenePrompts?: Record<string, string>;
}
/** 图片重排模型配置，不改变已有图片向量或生成服务。 */
export interface RerankerSettings {
  enabled: boolean;
  endpoint: string;
  model: string;
  /** 全局默认值必填0–1，旧配置可缺失；不影响已有任务。 */
  threshold?: number | null;
}
/** 服务最多返回三条推荐词，cached 表示读取已保存结果，没有触发新生成。 */
export interface SearchRecommendations {
  phrases: string[];
  cached: boolean;
}
export interface SearchState {
  schema: 1;
  datasets: SearchDataset[];
  candidates: Candidate[];
  histories: SearchSnapshot[];
  settings: SearchSettings;
  images?: SearchImage[];
  jobs?: SearchJob[];
}
export interface InheritanceInput {
  enabled: boolean;
  templateId: string;
  projectIds: string[];
  choices: Record<string, string>;
}
export interface GenerateInput extends InheritanceInput {
  sampleIds: string[];
  name: string;
  description: string;
  sceneIds: number[];
}

/** 追加成功含已存在成员；两者都已进入目标，因此对应候选一并移除。 */
export interface AppendCandidatesResult {
  datasetId: number;
  added: number;
  skipped: number;
  removed: number;
}

/** 服务端向量任务进度，页面只轮询，不人工伪造完成。 */
export interface SearchJob {
  id: string;
  datasetId: number;
  status: "queued" | "running" | "done" | "partial" | "failed";
  completed: number;
  total: number;
  errors: { sampleId?: string; reason: string }[];
  error?: string;
}

/** 后台逐图重排任务；completed包括成功及明确失败，等待项不计进度。 */
export interface RerankTask {
  id: string;
  searchId: string;
  userId: string;
  status:
    | "queued"
    | "running"
    | "pausing"
    | "paused"
    | "done"
    | "partial"
    | "failed";
  sampleIds: string[];
  results: { sampleId: string; rerankScore: number }[];
  failures: { sampleId: string; reason: string }[];
  activeSampleId: string | null;
  completed: number;
  total: number;
  model: string;
  revision: string;
  threshold: number | null;
  error?: string;
  annotationPromptVersion?: string | null;
  workflowVersionId?: number;
  workflowId?: string;
  inputType?: "image" | "text";
  sent?: number;
  skipped?: { sampleId: string; reason: string }[];
}
