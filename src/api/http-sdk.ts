import { toLogin } from "@/router/toLogin";

// 同一页面的并发 401 只向顶层通知一次。
let loginNotificationSent = false;

/** 请求前配置，重复请求取消默认关闭，函数策略可按请求生成 key。 */
export interface SdkRequestConfig {
  url?: string;
  params?: object;
  headers?: HeadersInit;
  signal?: AbortSignal;
  /** DELETE 等无独立 data 参数的方法通过配置传递请求体。 */
  data?: unknown;
  autoCancel?:
    | boolean
    | string
    | ((config: SdkRequestConfig) => string | undefined);
}
/** 保留 API 层依赖的响应包装，业务码由 API 层校验。 */
export interface SdkResponse<T> {
  data: T;
  status: number;
  statusText: string;
  headers: Headers;
  config: SdkRequestConfig;
}
/** 统一错误保留 HTTP 状态、业务数据和底层异常。 */
export interface SdkHttpError extends Error {
  code: string;
  status?: number;
  data?: unknown;
  originalError: unknown;
}
const pending = new Map<string, AbortController>();

/** 优先读取内层业务提示，再读取外层提示，不依赖国际化框架。 */
function readMessage(data: unknown): string | undefined {
  if (!data || typeof data !== "object") return undefined;
  const value = data as { message?: unknown; data?: { message?: unknown } };
  if (typeof value.data?.message === "string" && value.data.message)
    return value.data.message;
  return typeof value.message === "string" && value.message
    ? value.message
    : undefined;
}

/** 取消使用 ERR_CANCELED 标识，其余异常保留可供宿主展示的消息。 */
function createError(
  code: string,
  originalError: unknown,
  response?: SdkResponse<unknown>,
): SdkHttpError {
  return Object.assign(
    new Error(
      readMessage(response?.data) ||
        (originalError instanceof Error
          ? originalError.message
          : "Request failed"),
    ),
    {
      name: "SdkHttpError",
      code,
      status: response?.status,
      data: response?.data,
      originalError,
    },
  );
}

/** 保留空响应及非 JSON 文本，兼容现有 API 转换规则。 */
async function readResponseData(raw: Response): Promise<unknown> {
  const text = await raw.text();
  if (!text) return text;
  try {
    return JSON.parse(text);
  } catch {
    // 非 JSON 响应沿用原始文本，由业务层判断其内容。
    return text;
  }
}

/** 复现 Cookie、取消、400 放行与错误转换；401 共用登录入口，不依赖平台 UI。 */
async function request<T>(
  method: string,
  path: string,
  data?: unknown,
  options: SdkRequestConfig = {},
): Promise<SdkResponse<T>> {
  const config = { ...options, url: path };
  const policy = config.autoCancel;
  const key =
    typeof policy === "function"
      ? policy(config)
      : typeof policy === "string"
        ? policy
        : policy
          ? path
          : undefined;
  const controller = new AbortController();
  const abort = () => controller.abort();
  // 外部取消与重复取消共同控制本次请求，完成后释放监听。
  if (config.signal?.aborted) abort();
  else config.signal?.addEventListener("abort", abort, { once: true });
  if (key) {
    pending.get(key)?.abort();
    pending.set(key, controller);
  }
  try {
    const base = import.meta.env.VITE_API_BASE_URL || "";
    const address = /^https?:\/\//i.test(path)
      ? path
      : `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
    const url = new URL(address, window.location.href);
    // 参数跳过 null/undefined；数组沿用 Axios 默认的 [] 后缀。
    for (const [name, value] of Object.entries(config.params ?? {})) {
      if (value == null) continue;
      for (const item of Array.isArray(value) ? value : [value]) {
        if (item != null)
          url.searchParams.append(
            Array.isArray(value) ? `${name}[]` : name,
            String(item),
          );
      }
    }
    const headers = new Headers(config.headers);
    if (data !== undefined && !headers.has("Content-Type"))
      headers.set("Content-Type", "application/json");
    const raw = await fetch(url, {
      method,
      headers,
      credentials: "include",
      signal: controller.signal,
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    // 收到状态立即处理，即使失效响应体为空或不可读取也不能漏掉登录通知。
    if (raw.status === 401) {
      const response: SdkResponse<unknown> = {
        data: undefined,
        status: raw.status,
        statusText: raw.statusText,
        headers: raw.headers,
        config,
      };
      let cause: unknown = new Error("Request failed with status code 401");
      try {
        // 嵌入页面的登录失效必须由 top 退出，避免某层 iframe 单独展示登录页。
        if (window.top && window.top !== window) {
          if (!loginNotificationSent) {
            window.top.postMessage(
              {
                channel: "scenario-annotation",
                protocolVersion: "1.0",
                type: "TO_LOGIN",
                target: "scenario",
                source:
                  window.frameElement?.getAttribute(
                    "data-scenario-platform-type",
                  ) || "platform",
              },
              window.location.origin,
            );
            loginNotificationSent = true;
          }
        } else {
          await toLogin();
        }
      } catch (error) {
        // 导航或响应体读取失败仍保留已确认的 HTTP 401。
        cause = error;
      }
      try {
        response.data = await readResponseData(raw);
      } catch (error) {
        // 导航或响应体读取失败仍保留已确认的 HTTP 401。
        cause = error;
      }
      throw createError("ERR_BAD_REQUEST", cause, response);
    }
    const body = await readResponseData(raw);
    const response: SdkResponse<T> = {
      data: body as T,
      status: raw.status,
      statusText: raw.statusText,
      headers: raw.headers,
      config,
    };
    if (!raw.ok && raw.status !== 400)
      throw createError(
        raw.status >= 500 ? "ERR_BAD_RESPONSE" : "ERR_BAD_REQUEST",
        new Error(`Request failed with status code ${raw.status}`),
        response,
      );
    return response;
  } catch (error) {
    // 已确认的 HTTP 错误优先保留，避免响应读取期间的取消覆盖 401。
    if (error instanceof Error && error.name === "SdkHttpError") throw error;
    if (controller.signal.aborted) throw createError("ERR_CANCELED", error);
    throw createError("ERR_NETWORK", error);
  } finally {
    config.signal?.removeEventListener("abort", abort);
    // 旧请求完成不能删除后续请求的取消控制器。
    if (key && pending.get(key) === controller) pending.delete(key);
  }
}

/** 常用请求入口沿用 Axios 参数顺序，共用响应转换与取消规则。 */
const http = {
  get: <T>(url: string, config?: SdkRequestConfig) =>
    request<T>("GET", url, undefined, config),
  post: <T>(url: string, data?: unknown, config?: SdkRequestConfig) =>
    request<T>("POST", url, data, config),
  /** 更新资源，JSON 请求体作为第二个参数传入。 */
  put: <T>(url: string, data?: unknown, config?: SdkRequestConfig) =>
    request<T>("PUT", url, data, config),
  /** 删除资源，可通过 config.data 提交 JSON 请求体。 */
  delete: <T>(url: string, config?: SdkRequestConfig) =>
    request<T>("DELETE", url, config?.data, config),
};
export default http;
