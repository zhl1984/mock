import utils from "@/utils";
import type {
  GenerationSettings,
  MultimodalSettings,
  RerankerSettings,
  SearchQuery,
  SearchRecommendations,
  SearchSettings,
  SearchImportStage,
} from "@/api/semantic-search/types";

/** 固定使用源码样例，不存在环境变量启用真实请求的入口。 */
export const liveSearchEnabled = false;
export const liveSearchRoot = "mock://semantic-search";
export const defaultGenerationSettings: GenerationSettings = {
  enabled: true,
  endpoint: `${liveSearchRoot}/generation`,
  model: "mock-generation-v1",
};
export const defaultRerankerSettings: RerankerSettings = {
  enabled: true,
  endpoint: `${liveSearchRoot}/reranker`,
  model: "mock-reranker-v1",
  threshold: 0.5,
};
export const defaultMultimodalSettings: MultimodalSettings = {
  enabled: true,
  endpoint: `${liveSearchRoot}/multimodal`,
  model: "mock-vision-v1",
};
export interface ConnectionTest {
  ok: boolean;
  dimension?: number;
  model?: string;
  bucket?: string;
  elapsedMs?: number;
  operations?: string[];
}
export interface GenerationConnectionTest {
  ok: boolean;
  model: string;
  elapsedMs: number;
}
export interface RerankerConnectionTest extends GenerationConnectionTest {
  revision: string;
  score: number;
}
export interface MultimodalConnectionTest extends GenerationConnectionTest {
  revision: string;
}
export interface StorageScan {
  id: string;
  count: number;
  failed: number;
}
export interface ImportInput {
  name: string;
  description: string;
  sceneIds: number[];
  autoVector: boolean;
  source: "browser" | "storage";
  files?: File[];
  scanId?: string;
  onProgress?: (percent: number) => void;
  onStage?: (stage: SearchImportStage) => void;
}

/** 空地址不报告通过；其余地址只作为模拟配置，不解析或访问目标服务。 */
function validateEndpoint(endpoint: string): void {
  if (!endpoint.trim()) throw new Error("请输入模拟服务地址");
}
/** 模拟向量探针，结果明确使用 mock 模型身份。 */
export async function testVectorConnection(
  endpoint: string,
): Promise<ConnectionTest> {
  validateEndpoint(endpoint);
  return { ok: true, dimension: 2048, model: "mock-vector-v1", elapsedMs: 12 };
}
/** 模拟对象存储读写权限，不访问任何真实桶。 */
export async function testStorageConnection(
  connection: SearchSettings["connections"][number],
): Promise<ConnectionTest> {
  if (!connection.bucket.trim()) throw new Error("请输入模拟存储桶名称");
  return {
    ok: true,
    bucket: connection.bucket,
    elapsedMs: 8,
    operations: ["read", "write", "delete"],
  };
}
/** 模拟生成服务连接测试，配置只用于界面演示。 */
export async function testGenerationConnection(
  config: GenerationSettings,
): Promise<GenerationConnectionTest> {
  validateEndpoint(config.endpoint);
  return { ok: true, model: "mock-generation-v1", elapsedMs: 18 };
}
/** 模拟重排模型返回完整版本和评分字段。 */
export async function testRerankerConnection(
  config: RerankerSettings,
): Promise<RerankerConnectionTest> {
  validateEndpoint(config.endpoint);
  return {
    ok: true,
    model: "mock-reranker-v1",
    revision: "local-v1",
    score: 0.86,
    elapsedMs: 16,
  };
}
/** 模拟视觉模型探针，与真实推理服务完全解耦。 */
export async function testMultimodalConnection(
  config: MultimodalSettings,
): Promise<MultimodalConnectionTest> {
  validateEndpoint(config.endpoint);
  return {
    ok: true,
    model: "mock-vision-v1",
    revision: "local-v1",
    elapsedMs: 20,
  };
}
const recommendations = new Map<string, string[]>();
/** 每个账号及查询独立缓存推荐词；刷新操作在当前会话替换。 */
export async function getRecommendations(
  userId: string,
  query: SearchQuery,
  sceneName: string,
  refresh = false,
): Promise<SearchRecommendations> {
  const key = JSON.stringify([userId, query]);
  const cached = recommendations.has(key) && !refresh;
  if (!cached) {
    const subject = query.text.trim() || sceneName.trim() || "道路";
    recommendations.set(key, [
      `${subject}车辆与行人`,
      `${subject}夜间光照`,
      `${subject}复杂路口`,
    ]);
  }
  return { phrases: utils.cloneDeep(recommendations.get(key)!), cached };
}
/** 返回随项目发布的样例扫描数量，绝不读取配置指向的远端。 */
export async function scanRemoteStorage(
  connection: SearchSettings["connections"][number],
): Promise<StorageScan> {
  if (!connection.bucket.trim()) throw new Error("请输入模拟存储桶名称");
  return { id: `mock-scan-${connection.id}`, count: 36, failed: 0 };
}
