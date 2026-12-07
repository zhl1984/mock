import axios from "axios";
import { i18n } from "@/locales";
import utils from "@/utils";
import { isMacImportMetadata } from "./import-metadata";
import type {
  SearchState,
  SearchDataset,
  SearchImportStage,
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
  "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform";
const seetaCloudProxy = "/__seetacloud";
/** 兼容尚未保存独立生成配置的历史设置，不改变向量服务地址。 */
export const defaultGenerationSettings: GenerationSettings = {
  enabled: true,
  endpoint: `${liveSearchRoot}/generation`,
  model: "",
};
/** 旧环境未声明重排服务时保持关闭，不伪报已经部署。 */
export const defaultRerankerSettings: RerankerSettings = {
  enabled: false,
  endpoint: `${liveSearchRoot}/reranker`,
  model: "",
  threshold: 0.5,
};
/** 旧环境默认关闭，只有已部署服务声明配置后才启用。 */
export const defaultMultimodalSettings: MultimodalSettings = {
  enabled: false,
  endpoint: `${liveSearchRoot}/multimodal`,
  model: "",
};
/** 开发环境经 Vite 代理调用演示服务。 */
export function resolveSeetaCloudBaseUrl(baseURL?: string): string {
  const target = baseURL ?? liveSearchRoot;
  if (import.meta.env.DEV && !__WF1002_LOCAL__ && target === liveSearchRoot) {
    return seetaCloudProxy;
  }
  return target;
}

/** 开发环境将演示 API 下的 fetch 地址改写为同源代理路径。 */
export function toSeetaCloudFetchUrl(url: string | URL): string {
  const raw = typeof url === "string" ? url : url.toString();
  if (import.meta.env.DEV && raw.startsWith(`${liveSearchRoot}/`)) {
    return `${seetaCloudProxy}${raw.slice(liveSearchRoot.length)}`;
  }
  return raw;
}

const client = axios.create({
  baseURL: __WF1002_LOCAL__ ? "/__wf1002" : resolveSeetaCloudBaseUrl(),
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
  baseURL?: string;
  /** 仅长推理调用显式覆盖，普通检索和配置读取沿用客户端默认超时。 */
  timeout?: number;
}
/** 数据集管理与工作流试点隔离，目录、图库和更新均使用演示环境。 */
export const datasetSearchTransport: RemoteRequestTransport = {
  baseURL: liveSearchRoot,
};

/** API层统一适配业务响应；本地代理仅覆盖传输地址，不提供mock回退。 */
export async function remoteRequest<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  data?: unknown,
  transport?: RemoteRequestTransport,
): Promise<T> {
  // 部署站仅代理两个页面共用的只读初始化请求。
  const useDeployedStateProxy =
    import.meta.env.PROD &&
    !__WF1002_LOCAL__ &&
    method === "GET" &&
    path === "/state" &&
    (!transport?.baseURL || transport.baseURL === liveSearchRoot);
  try {
    const response = await client.request<Result<T>>({
      method,
      url: path,
      data,
      ...(useDeployedStateProxy
        ? { baseURL: seetaCloudProxy }
        : transport?.baseURL
          ? { baseURL: resolveSeetaCloudBaseUrl(transport.baseURL) }
          : {}),
      ...(transport?.timeout !== undefined
        ? { timeout: transport.timeout }
        : {}),
      ...(data instanceof Blob
        ? { headers: { "Content-Type": "application/octet-stream" } }
        : {}),
    });
    if (response.data.code !== "0")
      throw Object.assign(
        new Error(
          response.data.message || i18n.global.t("semanticSearch.failed"),
        ),
        { status: response.status ?? 200 },
      );
    return response.data.data as T;
  } catch (error) {
    if (axios.isAxiosError<Result<never>>(error))
      throw Object.assign(
        new Error(
          error.response?.data?.message ||
            (error.response?.status
              ? i18n.global.t("semanticSearch.serviceHttpFailure", {
                  status: error.response.status,
                })
              : error.code === "ECONNABORTED" || error.code === "ETIMEDOUT"
                ? i18n.global.t("semanticSearch.serviceRequestTimeout")
                : i18n.global.t("semanticSearch.serviceUnavailable")),
        ),
        { status: error.response?.status, code: error.code },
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
  transport?: RemoteRequestTransport,
) => remoteRequest<void>("PUT", `/datasets/${id}`, patch, transport);
export const buildRemoteVectors = (
  id: number,
  transport?: RemoteRequestTransport,
) =>
  remoteRequest<{ id: string }>(
    "POST",
    `/datasets/${id}/vectors`,
    undefined,
    transport,
  );
export const generateRemoteDataset = (input: GenerateInput) =>
  remoteRequest<SearchDataset>("POST", "/datasets/generate", input);
/** 保存模型设置；旧服务整份替换时携带刚读取的存储配置，避免页面快照覆盖。 */
export const saveRemoteSettings = async (settings: SearchSettings) => {
  const state = await remoteRequest<{
    capabilities?: { storageSettingsManaged?: boolean };
    settings?: { connections?: SearchSettings["connections"] };
  }>("GET", "/state");
  const { connections: _connections, ...editable } = settings;
  // 新服务自行保护对象存储，页面仅提交可编辑的模型与检索字段。
  if (state?.capabilities?.storageSettingsManaged === true)
    return remoteRequest<void>("PUT", "/settings", editable);
  // 兼容旧服务的整体替换协议；读取失败或缺失配置时不能冒险清空连接。
  const connections = state?.settings?.connections;
  if (!Array.isArray(connections))
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return remoteRequest<void>("PUT", "/settings", { ...editable, connections });
};
export interface ConnectionTest {
  ok: boolean;
  dimension?: number;
  model?: string;
  bucket?: string;
  elapsedMs?: number;
  operations?: string[];
}
/** 兼容本项目演示目录的旧地址，只在探针参数中补齐部署端口。 */
function resolveProbeEndpoint(endpoint: string, path = ""): string {
  if (endpoint.replace(/\/+$/, "") !== `${liveSearchRoot}${path}`)
    return endpoint;
  const deployed = new URL(`${liveSearchRoot}${path}`);
  deployed.port = "8443";
  return deployed.href;
}

/** Vector testing performs actual text encoding and verifies returned dimension. */
export const testVectorConnection = (endpoint: string) =>
  remoteRequest<ConnectionTest>("POST", "/test/vector", {
    endpoint: resolveProbeEndpoint(endpoint),
  });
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
/** 读取平台报告的部署模型，供需要模型名称的探针使用。 */
async function loadProbeModel(
  service: "generation" | "reranker" | "multimodal",
  model = "",
): Promise<string> {
  if (model.trim()) return model;
  const info = await remoteRequest<{ model?: unknown }>("GET", `/${service}`);
  if (typeof info?.model !== "string" || !info.model.trim())
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return info.model.trim();
}

/** 按服务地址和部署返回的模型名运行生成探针，返回模型名称和耗时。 */
export async function testGenerationConnection(
  endpoint: string,
): Promise<GenerationConnectionTest> {
  const result = await remoteRequest<GenerationConnectionTest>(
    "POST",
    "/test/generation",
    {
      endpoint: resolveProbeEndpoint(endpoint, "/generation"),
      enabled: true,
      model: await loadProbeModel("generation"),
    },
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
    {
      ...config,
      endpoint: resolveProbeEndpoint(config.endpoint, "/reranker"),
      model: await loadProbeModel("reranker", config.model),
    },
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
  onStage?: (stage: SearchImportStage) => void;
}
/** Chunk acknowledgements drive progress. Retrying the same File resumes from server offset. */
const uploadIds = new WeakMap<File, string>();
// 仅当前File对象有效；结果不确定时保留拒绝结果，不能因重试重复创建同一数据集。
const importAttempts = new WeakMap<
  File,
  { signature: string; promise: Promise<SearchDataset>; uncertain: boolean }
>();
/** 连接中断、超时或网关失败不能证明服务端停止了解压入库。 */
function importOutcomeUncertain(cause: unknown): boolean {
  const status =
    cause && typeof cause === "object" && "status" in cause
      ? cause.status
      : undefined;
  return typeof status !== "number" || status >= 500 || status === 408;
}
/** 分别确认分块上传与入库响应；结果不确定时保留请求，不自动重复创建。 */
export async function importRemoteDataset(
  input: ImportInput,
): Promise<SearchDataset> {
  const uploads: string[] = [];
  const files = input.files ?? [];
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const firstFile =
    input.source === "browser" && files.length === 1 ? files[0] : undefined;
  const signature = JSON.stringify([
    input.name,
    input.description,
    input.sceneIds,
    input.autoVector,
  ]);
  const previous = firstFile ? importAttempts.get(firstFile) : undefined;
  if (previous && (previous.uncertain || previous.signature === signature)) {
    if (previous.uncertain) input.onStage?.("uncertain");
    return previous.promise;
  }
  let completed = 0;
  input.onStage?.("uploading");
  try {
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
        // 演示网关限制单次请求体，512KiB分块避免413并继续按服务端偏移续传。
        const end = Math.min(offset + 512 * 1024, file.size);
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
  } catch (cause) {
    const reason =
      cause instanceof Error
        ? cause.message
        : i18n.global.t("semanticSearch.failed");
    throw new Error(
      i18n.global.t("datasetImport.uploadPhaseFailed", { reason }),
    );
  }
  // 原始字节上传完毕后，单独展示解压入库阶段；此时向量结果尚未确认。
  input.onStage?.("importing");
  const promise = remoteRequest<SearchDataset>("POST", "/imports", {
    name: input.name,
    description: input.description,
    sceneIds: input.sceneIds,
    autoVector: input.autoVector,
    source: input.source,
    uploads,
    scanId: input.scanId,
  })
    .then((dataset) => {
      if (!dataset || !Number.isSafeInteger(dataset.id) || dataset.id <= 0)
        throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
      input.onStage?.("confirmed");
      return dataset;
    })
    .catch((cause: unknown) => {
      const reason =
        cause instanceof Error
          ? cause.message
          : i18n.global.t("semanticSearch.failed");
      if (importOutcomeUncertain(cause)) {
        if (firstFile) {
          const attempt = importAttempts.get(firstFile);
          if (attempt) attempt.uncertain = true;
        }
        input.onStage?.("uncertain");
        throw new Error(
          i18n.global.t("datasetImport.importOutcomeUnknown", { reason }),
        );
      }
      // 明确的业务校验失败允许修正后重试；网络失败绝不重发创建请求。
      if (firstFile) importAttempts.delete(firstFile);
      throw new Error(
        i18n.global.t("datasetImport.importPhaseFailed", { reason }),
      );
    });
  if (firstFile)
    importAttempts.set(firstFile, { signature, promise, uncertain: false });
  return promise;
}

/** 多模态探针必须返回实际视觉推理模型及版本，不能以健康响应冒充。 */
export async function testMultimodalConnection(
  config: MultimodalSettings,
): Promise<MultimodalConnectionTest> {
  const result = await remoteRequest<MultimodalConnectionTest>(
    "POST",
    "/test/multimodal",
    {
      ...config,
      endpoint: resolveProbeEndpoint(config.endpoint, "/multimodal"),
      model: await loadProbeModel("multimodal", config.model),
    },
  );
  if (
    !result ||
    typeof result.ok !== "boolean" ||
    typeof result.model !== "string" ||
    !result.model.trim() ||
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
