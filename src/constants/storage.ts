/* Session Storage */
// 登录模式
export const LOGIN_PLATFORM = "login-platform";
/** 登录来源只控制过期跳转；保留 1/2 兼容已有会话缓存。 */
export const LOGIN_SOURCE = {
  NORMAL: "1",
  ADMIN: "2",
  EXPERT_CLOUD: "expert-cloud",
} as const;
// 界面面包屑路径
export const BREADCRUMB_STORAGE_KEY = "main-layout-breadcrumb-path-list";

/* Local Storage */
