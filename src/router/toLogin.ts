import { LOGIN_PLATFORM } from "@/constants/storage";

let loginRedirectPromise: Promise<void> | null = null;

/** 执行一次整页登录跳转，保留原登录平台、部署路径与显式返回地址规则。 */
async function redirectToLogin(toFullPath?: string): Promise<void> {
  const base = new URL(
    import.meta.env.BASE_URL || "/",
    window.location.origin,
  ).pathname.replace(/\/+$/, "");
  const loginPath = `${base}/login`;
  const adminLoginPath = `${base}/admin/login`;
  const currentPath = window.location.pathname.replace(/\/+$/, "");
  // 登录页本身收到 401 时不刷新，避免登录接口失败引发循环。
  if (currentPath === loginPath || currentPath === adminLoginPath) return;
  const platform = window.sessionStorage.getItem(LOGIN_PLATFORM);
  const target = platform === "2" ? adminLoginPath : loginPath;
  const query = toFullPath
    ? `?${new URLSearchParams({ redirect: toFullPath }).toString()}`
    : "";
  // 整页替换会统一重建宿主 Vue/Pinia 状态；SDK 自身无需导入这些依赖。
  window.location.replace(`${target}${query}`);
}

/** 合并当前窗口的并发登录跳转；只负责导航，不处理 SDK 消息或窗口层级。 */
export async function toLogin(toFullPath?: string): Promise<void> {
  if (loginRedirectPromise) {
    await loginRedirectPromise;
    return;
  }
  loginRedirectPromise = redirectToLogin(toFullPath);
  try {
    await loginRedirectPromise;
  } finally {
    loginRedirectPromise = null;
  }
}

// 两个请求模块共享通知状态，避免同页重复 401 多次发送。
let loginNotificationSent = false;

/** 请求鉴权失败时通知顶层场景；已处于顶层则执行本地登录导航。 */
export async function requestLogin(): Promise<void> {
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
            window.frameElement?.getAttribute("data-scenario-platform-type") ||
            "platform",
        },
        window.location.origin,
      );
      loginNotificationSent = true;
    }
  } else {
    await toLogin();
  }
}
