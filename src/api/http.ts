/** 保留历史错误消息工具，UI 分支不创建任何网络客户端。 */
export function getHttpResponseMessage(response: unknown): string | undefined {
  if (typeof response !== "object" || response === null) return undefined;
  const outer = response as { message?: unknown; data?: unknown };
  const inner =
    typeof outer.data === "object" && outer.data !== null
      ? (outer.data as { message?: unknown })
      : undefined;
  if (typeof inner?.message === "string" && inner.message) return inner.message;
  return typeof outer.message === "string" && outer.message
    ? outer.message
    : undefined;
}
/** 未迁移调用明确失败；不保留 URL 路由分发表、拦截器或真实请求开关。 */
async function rejectHttp<T = unknown>(
  ..._args: unknown[]
): Promise<{ data: T }> {
  throw new Error(
    "UI branch forbids HTTP APIs; call the corresponding src/mock module",
  );
}
const disabledHttp = {
  get: rejectHttp,
  post: rejectHttp,
  put: rejectHttp,
  patch: rejectHttp,
  delete: rejectHttp,
  request: rejectHttp,
};
export default disabledHttp;
