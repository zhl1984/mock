import axios from "axios";
import { i18n } from "@/locales";
import utils from "@/utils";
import { isMacImportMetadata } from "./import-metadata";
import type {
  SearchState,
  SearchDataset,
  SearchQuery,
  SearchSnapshot,
  GenerateInput,
  SearchSettings,
  GenerationSettings,
  MultimodalSettings,
  RerankerSettings,
  SearchRecommendations,
} from "./types";

// Tests retain deterministic project fixtures; running pages use only the deployed real API.
export const liveSearchEnabled = !import.meta.env.VITEST;
export const liveSearchRoot =
  "https://u619798-ys2v-7eafc909.weste.seetacloud.com:8443/api/platform";
/** 兼容尚未保存独立生成配置的历史设置，不改变向量服务地址。 */
export const defaultGenerationSettings: GenerationSettings = {
  enabled: true,
  endpoint: `${liveSearchRoot}/generation`,
  model: "Qwen3-VL-2B-Instruct",
};
/** 旧环境未声明重排服务时保持关闭，不伪报已经部署。 */
export const defaultRerankerSettings: RerankerSettings = {
  enabled: false,
  endpoint: `${liveSearchRoot}/reranker`,
  model: "Qwen3-VL-Reranker-2B",
  threshold: 0.5,
};
/** 旧环境默认关闭，只有已部署服务声明配置后才启用。 */
export const defaultMultimodalSettings: MultimodalSettings = {
  enabled: false,
  endpoint: `${liveSearchRoot}/multimodal`,
  model: "Qwen2.5-VL-7B-Instruct-AWQ",
};
const client = axios.create({
  baseURL: liveSearchRoot,
  timeout: 120000,
  withCredentials: false,
});
interface Result<T> {
  code: string;
  message?: string;
  data?: T;
}
/** 专用本地设计服务可经同源代理转发；缺省保持已有远端请求。 */
export interface RemoteRequestTransport {
  baseURL: string;
}

/** API层统一适配业务响应；本地代理仅覆盖传输地址，不提供mock回退。 */
export async function remoteRequest<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  data?: unknown,
  transport?: RemoteRequestTransport,
): Promise<T> {
  try {
    const response = await client.request<Result<T>>({
      method,
      url: path,
      data,
      ...(transport ? { baseURL: transport.baseURL } : {}),
      ...(data instanceof Blob
        ? { headers: { "Content-Type": "application/octet-stream" } }
        : {}),
    });
    if (response.data.code !== "0")
      throw new Error(
        response.data.message || i18n.global.t("semanticSearch.failed"),
      );
    return response.data.data as T;
  } catch (error) {
    if (axios.isAxiosError<Result<never>>(error))
      throw new Error(
        error.response?.data?.message ||
          i18n.global.t("semanticSearch.serviceUnavailable"),
      );
    throw error;
  }
}
/** Fetch durable server state; images and upload metadata are real, not seed data. */
export async function loadRemoteState(
  transport?: RemoteRequestTransport,
): Promise<SearchState> {
  const state = await remoteRequest<SearchState>(
    "GET",
    "/state",
    undefined,
    transport,
  );
  if (
    !state ||
    !Array.isArray(state.datasets) ||
    !Array.isArray(state.images) ||
    !state.settings
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  // 兼容既有导入的元数据误报，不修改服务端历史，不删除真实坏图/任务错误。
  return {
    ...state,
    datasets: state.datasets.map((dataset) => {
      const errors = dataset.errors ?? [];
      const visibleErrors = errors.filter(
        (error) => !error.name || !isMacImportMetadata(error.name),
      );
      if (visibleErrors.length === errors.length) return dataset;
      return {
        ...dataset,
        errors: visibleErrors,
        failed: Math.max(
          0,
          dataset.failed - (errors.length - visibleErrors.length),
        ),
      };
    }),
  };
}
/** Named API calls keep request details out of pages and stores. */
export const searchRemote = (userId: string, query: SearchQuery) =>
  remoteRequest<SearchSnapshot>("POST", "/searches", { userId, query });
export const updateRemoteDataset = (
  id: number,
  patch: Pick<Partial<SearchDataset>, "autoVector" | "sceneIds">,
) => remoteRequest<void>("PUT", `/datasets/${id}`, patch);
export const buildRemoteVectors = (id: number) =>
  remoteRequest<{ id: string }>("POST", `/datasets/${id}/vectors`);
export const generateRemoteDataset = (input: GenerateInput) =>
  remoteRequest<SearchDataset>("POST", "/datasets/generate", input);
export const saveRemoteSettings = (settings: SearchSettings) =>
  remoteRequest<void>("PUT", "/settings", settings);
export interface ConnectionTest {
  ok: boolean;
  dimension?: number;
  model?: string;
  bucket?: string;
  elapsedMs?: number;
  operations?: string[];
}
/** Vector testing performs actual text encoding and verifies returned dimension. */
export const testVectorConnection = (endpoint: string) =>
  remoteRequest<ConnectionTest>("POST", "/test/vector", { endpoint });
/** Storage testing performs a write/read/delete probe against the configured S3 bucket. */
export const testStorageConnection = (
  connection: SearchSettings["connections"][number],
) => remoteRequest<ConnectionTest>("POST", "/test/storage", connection);
/** 生成连接测试的真实模型与耗时，不复用向量测试结果。 */
export interface GenerationConnectionTest {
  ok: boolean;
  model: string;
  elapsedMs: number;
}
/** 提交生成配置执行真实连接测试；目标白名单由服务端约束。 */
export async function testGenerationConnection(
  config: GenerationSettings,
): Promise<GenerationConnectionTest> {
  const result = await remoteRequest<GenerationConnectionTest>(
    "POST",
    "/test/generation",
    config,
  );
  // 业务成功仍需检查载荷，避免缺失模型或耗时被误展示为测试成功。
  if (
    !result ||
    typeof result.ok !== "boolean" ||
    typeof result.model !== "string" ||
    !result.model.trim() ||
    typeof result.elapsedMs !== "number" ||
    !Number.isFinite(result.elapsedMs) ||
    result.elapsedMs < 0
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return result;
}
/** 重排探针返回真实图文分数及具体部署版本。 */
export interface RerankerConnectionTest extends GenerationConnectionTest {
  revision: string;
  score: number;
}
/** 提交重排配置执行真实图文评分；失败不得用向量或健康检查结果代替。 */
export async function testRerankerConnection(
  config: RerankerSettings,
): Promise<RerankerConnectionTest> {
  const result = await remoteRequest<RerankerConnectionTest>(
    "POST",
    "/test/reranker",
    config,
  );
  // 成功业务码不能替代载荷校验，避免未评分响应显示为模型可用。
  if (
    !result ||
    typeof result.ok !== "boolean" ||
    typeof result.model !== "string" ||
    !result.model.trim() ||
    typeof result.revision !== "string" ||
    !result.revision.trim() ||
    typeof result.score !== "number" ||
    !Number.isFinite(result.score) ||
    result.score < 0 ||
    result.score > 1 ||
    typeof result.elapsedMs !== "number" ||
    !Number.isFinite(result.elapsedMs) ||
    result.elapsedMs < 0
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return result;
}
/** 按账号首次自动生成，其后读取持久化推荐；refresh=true 仅供手动换一批。 */
export async function getRecommendations(
  userId: string,
  query: SearchQuery,
  sceneName: string,
  refresh = false,
): Promise<SearchRecommendations> {
  const result = await remoteRequest<SearchRecommendations>(
    "POST",
    "/recommendations",
    { userId, query, sceneName, refresh },
  );
  // 服务端数据必须满足数量与元素契约，空数组是合法空态。
  if (
    !result ||
    !Array.isArray(result.phrases) ||
    result.phrases.length > 3 ||
    !result.phrases.every((phrase) => typeof phrase === "string") ||
    typeof result.cached !== "boolean"
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return result;
}
export interface StorageScan {
  id: string;
  count: number;
  failed: number;
}
export const scanRemoteStorage = (
  connection: SearchSettings["connections"][number],
) => remoteRequest<StorageScan>("POST", "/storage/scan", connection);
export interface ImportInput {
  name: string;
  description: string;
  sceneIds: number[];
  autoVector: boolean;
  source: "browser" | "storage";
  files?: File[];
  scanId?: string;
  onProgress?: (percent: number) => void;
}
/** Chunk acknowledgements drive progress. Retrying the same File resumes from server offset. */
const uploadIds = new WeakMap<File, string>();
export async function importRemoteDataset(
  input: ImportInput,
): Promise<SearchDataset> {
  const uploads: string[] = [];
  const files = input.files ?? [];
  const total = files.reduce((sum, file) => sum + file.size, 0);
  let completed = 0;
  for (const file of files) {
    let id = uploadIds.get(file);
    if (!id) {
      id = utils.createUUID();
      uploadIds.set(file, id);
    }
    const current = await remoteRequest<{ offset: number }>(
      "GET",
      `/uploads/${id}`,
    );
    if (
      !Number.isSafeInteger(current.offset) ||
      current.offset < 0 ||
      current.offset > file.size
    )
      throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
    for (let offset = current.offset; offset < file.size; ) {
      const end = Math.min(offset + 4 * 1024 * 1024, file.size);
      const params = new URLSearchParams({
        name: file.name,
        offset: String(offset),
        last: String(end === file.size),
      });
      const result = await remoteRequest<{ offset: number }>(
        "PUT",
        `/uploads/${id}?${params}`,
        file.slice(offset, end),
      );
      if (!Number.isSafeInteger(result.offset) || result.offset !== end)
        throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
      offset = result.offset;
      input.onProgress?.(
        Math.round(((completed + offset) / Math.max(total, 1)) * 100),
      );
    }
    completed += file.size;
    uploads.push(id);
  }
  return remoteRequest<SearchDataset>("POST", "/imports", {
    name: input.name,
    description: input.description,
    sceneIds: input.sceneIds,
    autoVector: input.autoVector,
    source: input.source,
    uploads,
    scanId: input.scanId,
  });
}

/** 多模态探针必须返回实际视觉推理模型及版本，不能以健康响应冒充。 */
export async function testMultimodalConnection(
  config: MultimodalSettings,
): Promise<MultimodalConnectionTest> {
  const result = await remoteRequest<MultimodalConnectionTest>(
    "POST",
    "/test/multimodal",
    config,
  );
  if (
    !result ||
    typeof result.ok !== "boolean" ||
    result.model !== config.model ||
    typeof result.revision !== "string" ||
    !result.revision.trim() ||
    typeof result.elapsedMs !== "number" ||
    !Number.isFinite(result.elapsedMs) ||
    result.elapsedMs < 0
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return result;
}
/** 真实图文连接测试返回模型身份、部署版本和耗时。 */
export interface MultimodalConnectionTest {
  ok: boolean;
  model: string;
  revision: string;
  elapsedMs: number;
}
