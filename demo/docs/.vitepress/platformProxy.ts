import type { ProxyOptions } from "vite";

const platformOrigin = "http://localhost:3000";

/**
 * 平台文档仍位于 demo origin；仅将资源入口指向平台开发服务。
 * 后续模块导入以原模块 URL 解析，使用平台自己的 Vite 客户端及 HMR。
 * 不改链接跳转，保证 /login 等文档仍经过同源代理。
 */
export function rewritePlatformHtml(html: string, origin: string): string {
  return html.replace(/<(script|link|img)\b[^>]*>/gi, (tag: string) =>
    tag.replace(/\b(src|href)=(['"])\/(?!\/)/gi, `$1=$2${origin}/`),
  );
}

/**
 * 仅平台入口 HTML 需要重写；响应状态、Cookie 与非 HTML 内容保持上游语义。
 * 禁用压缩请求以按 UTF-8 修改 Vite 开发 HTML，不修改原平台服务配置。
 */
function createPageProxy(origin: string): ProxyOptions {
  return {
    target: origin,
    changeOrigin: true,
    headers: { "accept-encoding": "identity" },
    selfHandleResponse: true,
    configure(proxy) {
      proxy.on("proxyRes", (upstream, _request, response) => {
        response.statusCode = upstream.statusCode ?? 502;
        for (const [name, value] of Object.entries(upstream.headers)) {
          // 内容重写后长度和验证标记失效，使用 Node 的分块传输。
          if (
            value !== undefined &&
            !["content-length", "transfer-encoding", "etag"].includes(name)
          ) {
            response.setHeader(name, value);
          }
        }
        const html = upstream.headers["content-type"]?.includes("text/html");
        // 包括非 HTML 响应在内，上游中断都应结束当前请求。
        upstream.on("error", (error: Error) => response.destroy(error));
        if (!html) {
          upstream.pipe(response);
          return;
        }
        const chunks: Buffer[] = [];
        upstream.on("data", (chunk: Buffer) => chunks.push(chunk));
        upstream.on("end", () => {
          response.end(
            rewritePlatformHtml(Buffer.concat(chunks).toString("utf8"), origin),
          );
        });
      });
    },
  };
}

/**
 * 只声明真实面板所需路径，绝不接管 demo 的根路径或 Vite 内部模块命名空间。
 * API 仍交给平台现有代理，不在文档站复制后端地址或鉴权逻辑。
 */
export function createPlatformProxy(
  origin = platformOrigin,
): Record<string, ProxyOptions> {
  const resourceProxy: ProxyOptions = {
    target: origin,
    changeOrigin: true,
  };
  return {
    "^/scenario-iframe(?:/|\\?|$)": createPageProxy(origin),
    "^/login(?:/|\\?|$)": createPageProxy(origin),
    "^/src/": { ...resourceProxy },
    "^/images/": { ...resourceProxy },
    "^/theme-init\\.js(?:\\?|$)": { ...resourceProxy },
    "^/api(?:/|\\?|$)": { ...resourceProxy },
  };
}
