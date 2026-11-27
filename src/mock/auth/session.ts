import type { LoginPayload, MemberInfo } from "@/api/auth";
import { LOGIN_PLATFORM } from "@/constants/storage";
import { MENU_TREE } from "@/router/menuTree";
import { cloneDeep } from "@/utils/lodash";

const demoName = "admin";
const demoPassword = "demo123456";
const demoPhone = "13800138000";
const demoCode = "999999";
const sessionKey = "ui-demo-auth-platform";

/** 密码校验仅识别预置演示账号。 */
export function matchesDemoPassword(data: LoginPayload): boolean {
  return (
    data.loginName.trim() === demoName && data.loginPassword === demoPassword
  );
}

/** 固定手机号的验证码在本地对照。 */
export function matchesDemoPhone(phone: string, code?: string): boolean {
  return (
    phone.trim() === demoPhone &&
    (code === undefined || code.trim() === demoCode)
  );
}

/** 根据入口构造设计资料，并为调用方提供独立菜单副本。 */
function createDemoMember(platform: number): MemberInfo {
  return {
    id: -1,
    merchantId: platform === 2 ? null : 40,
    loginName: demoName,
    userName: "本地设计管理员",
    phone: demoPhone,
    email: null,
    roleId: -1,
    roleCode: "R0",
    roleName: "系统管理员",
    workGroupId: null,
    workGroupName: null,
    jobDescription: "本地前端设计预览",
    menuTree: cloneDeep(MENU_TREE),
  };
}

/** 会话只记录登录入口，用户资料随读取重新从样例生成。 */
export function startDemoSession(platform: number): MemberInfo {
  const scope = platform === 2 ? 2 : 1;
  window.localStorage.setItem(sessionKey, String(scope));
  window.sessionStorage.setItem(LOGIN_PLATFORM, String(scope));
  return createDemoMember(scope);
}

/** 恢复同源页面共享的演示登录状态，新标签页无需再次登录。 */
export function readDemoSession(): MemberInfo | null {
  const platform =
    window.localStorage.getItem(sessionKey) ??
    window.sessionStorage.getItem(sessionKey);
  if (platform !== "1" && platform !== "2") return null;
  // 兼容迁移前同一标签页已登录的演示会话。
  window.localStorage.setItem(sessionKey, platform);
  return createDemoMember(Number(platform));
}

/** 清除登录标识，登录入口偏好由路由守卫用于选择跳转地址。 */
export function endDemoSession(): void {
  window.localStorage.removeItem(sessionKey);
  window.sessionStorage.removeItem(sessionKey);
}
