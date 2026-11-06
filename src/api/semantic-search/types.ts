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
  }[];
  generatedIds: number[];
}
export interface SearchSettings {
  endpoint: string;
  model: string;
  /** 独立生成服务；旧配置未包含此字段时由前端使用默认配置。 */
  generation?: GenerationSettings;
  threshold: number;
  historyDays: number;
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
