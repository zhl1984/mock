import {
  endDemoSession,
  matchesDemoPassword,
  matchesDemoPhone,
  readDemoSession,
  startDemoSession,
} from "@/mock/auth/session";
import { i18n } from "@/locales";

export type LoginPayload = {
  loginName: string;
  loginPassword: string;
  platform?: number;
};

export type LoginResult = {
  user?: MemberInfo;
};

export class AuthApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AuthApiError";
  }
}

export type MemberRoleCode = string;

export type MenuTreeNode = {
  id: number;
  parentId: number;
  menuName: string;
  menuType: number;
  permissionKey: string;
  children: MenuTreeNode[];
};

export type MemberInfo = {
  id: number;
  merchantId?: number | null;
  loginName: string;
  userName: string;
  phone?: string | null;
  email?: string | null;
  roleId: number;
  roleCode: MemberRoleCode;
  roleName: string;
  workGroupId: number | null;
  workGroupName: string | null;
  jobDescription: string | null;
  menuTree: MenuTreeNode[];
};

/** 校验演示账号和密码，建立入口对应的本地会话并返回资料。 */
export async function loginApi(data: LoginPayload): Promise<LoginResult> {
  if (!matchesDemoPassword(data)) {
    throw new AuthApiError("401", i18n.global.t("login.errors.default"));
  }
  return { user: startDemoSession(data.platform ?? 1) };
}

/** 校验手机号是否属于当前演示账号，供本地验证码倒计时使用。 */
export async function requestVerificationCodeApi(phone: string): Promise<void> {
  if (!matchesDemoPhone(phone)) {
    throw new AuthApiError("401", i18n.global.t("login.errors.default"));
  }
}

/** 对照本地手机号和验证码，返回与密码入口相同的用户资料。 */
export async function loginWithVerificationCodeApi(
  phone: string,
  code: string,
  platform: number,
): Promise<LoginResult> {
  if (!matchesDemoPhone(phone, code)) {
    throw new AuthApiError("401", i18n.global.t("login.errors.default"));
  }
  return { user: startDemoSession(platform) };
}

/** 从本地会话标识恢复当前登录账户的完整资料。 */
export async function getMemberInfoApi(): Promise<MemberInfo> {
  const user = readDemoSession();
  if (!user)
    throw new AuthApiError("401", i18n.global.t("login.errors.default"));
  return user;
}

/** 清除当前标签页的登录标识。 */
export async function logoutApi(): Promise<void> {
  endDemoSession();
}
