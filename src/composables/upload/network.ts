const CONNECTION_ERROR_CODES = new Set([
  "ECONNABORTED",
  "ERR_NETWORK",
  "ETIMEDOUT",
]);
const RETRYABLE_HTTP_STATUSES = new Set([408, 425, 429, 502, 503, 504]);

type ErrorLike = {
  code?: unknown;
  message?: unknown;
  response?: { status?: unknown };
  source?: { status?: unknown };
  status?: unknown;
};

/** 将未知异常安全收窄为可读取的网络错误结构。 */
function getErrorLike(error: unknown): ErrorLike | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  return error as ErrorLike;
}

/** 从 Uppy XHR、Axios 或原生错误中提取 HTTP 状态。 */
function getErrorStatus(error: unknown): number | undefined {
  const errorLike = getErrorLike(error);
  const status =
    errorLike?.source?.status ??
    errorLike?.response?.status ??
    errorLike?.status;
  return typeof status === "number" ? status : undefined;
}

/** 判断错误是否属于可等待网络恢复的连接类异常，避免把普通 4xx 当作断网。 */
export function isConnectionFailure(
  error: unknown,
  browserOnline: boolean,
): boolean {
  if (!browserOnline) return true;
  const errorLike = getErrorLike(error);
  const status = getErrorStatus(error);
  if (status === 0 || (status != null && RETRYABLE_HTTP_STATUSES.has(status)))
    return true;
  if (
    typeof errorLike?.code === "string" &&
    CONNECTION_ERROR_CODES.has(errorLike.code)
  )
    return true;
  const message =
    typeof errorLike?.message === "string"
      ? errorLike.message.toLowerCase()
      : "";
  return [
    "failed to fetch",
    "load failed",
    "network error",
    "network request failed",
    "request timeout",
  ].some((keyword) => message.includes(keyword));
}
