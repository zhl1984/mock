import http from "./http";

import { mockUsersMeMenuTree } from "@/api/member-menu.mock";
import type { MemberRoleCodeValue } from "@/constants/member";
import type { ApiResponse } from "@/types/api";

export type LoginPayload = {
  loginName: string;
  loginPassword: string;
  platform?: number;
};

export type LoginResult = {
  user?: MemberInfo;
  /** 当前密码为系统默认密码时，进入主页后需要提示用户修改。 */
  pwdChangeRequired?: boolean;
};

/** 登录入口。1 为非超级管理员入口，2 为超级管理员入口；不传时服务端默认为 1。 */
export type LoginPlatform = 1 | 2;

export type SendSmsLoginCodePayload = {
  phone: string;
  platform?: LoginPlatform;
};

export type SmsLoginPayload = {
  phone: string;
  verificationCode: string;
  platform?: LoginPlatform;
};

export type SmsLoginResult = {
  pwdChangeRequired: boolean;
};

export type ChangeOwnPasswordPayload = {
  oldPassword: string;
  newPassword: string;
  confirmPassword: string;
};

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
  loginName: string;
  userName: string;
  phone?: string | null;
  email?: string | null;
  roleId: number;
  roleCode: MemberRoleCodeValue;
  roleName: string;
  workGroupId: number | null;
  workGroupName: string | null;
  jobDescription: string | null;
  menuTree: MenuTreeNode[];
};

const AUTH_API = {
  login: "/auth/login",
  smsCode: "/auth/sms/code",
  smsLogin: "/auth/sms/login",
  info: "/users/me",
  changePassword: "/users/me/password",
  logout: "/auth/logout",
} as const;

/** 使用账号和密码登录，由服务端写入 HttpOnly Cookie 并返回可选用户资料。 */
export async function loginApi(data: LoginPayload): Promise<LoginResult> {
  const response = await http.post<ApiResponse<LoginResult>>(
    AUTH_API.login,
    data,
    {
      skipAuth: true,
    },
  );
  const result = response.data;
  if (result.code !== "0") {
    throw new Error(result.message);
  }
  return result.data ?? {};
}

/** 向已绑定账号的手机号发送六位登录验证码。 */
export async function sendSmsLoginCodeApi(
  data: SendSmsLoginCodePayload,
): Promise<void> {
  const response = await http.post<ApiResponse<null>>(AUTH_API.smsCode, data, {
    skipAuth: true,
  });
  const result = response.data;
  if (result.code !== "0") {
    throw new Error(result.message);
  }
}

/** 使用手机号和短信验证码登录，由服务端写入 HttpOnly Cookie。 */
export async function loginBySmsCodeApi(
  data: SmsLoginPayload,
): Promise<SmsLoginResult> {
  const response = await http.post<ApiResponse<SmsLoginResult>>(
    AUTH_API.smsLogin,
    data,
    {
      skipAuth: true,
    },
  );
  const result = response.data;
  if (result.code !== "0") {
    throw new Error(result.message);
  }
  return result.data;
}

/**
 * 当前登录成员修改自己的密码。
 * 成功后服务端撤销该成员的全部令牌并清除 Cookie，客户端需重新登录。
 */
export async function changeOwnPasswordApi(
  data: ChangeOwnPasswordPayload,
): Promise<void> {
  const response = await http.patch<ApiResponse<null>>(
    AUTH_API.changePassword,
    data,
  );
  const result = response.data;
  if (result.code !== "0") {
    throw new Error(result.message);
  }
}

/**
 * 获取当前登录用户的完整资料。
 * 用户字段仍使用 /users/me 的真实响应；menuTree 暂时套用设计分支 mock，补齐数据总览子菜单。
 */
export async function getMemberInfoApi(): Promise<MemberInfo> {
  const response = await http.get<ApiResponse<MemberInfo>>(AUTH_API.info, {
    skipError: true,
  });
  const member = response.data.data;
  // 资料缺失时保持原返回，避免 mock 把空响应补成菜单。
  if (!member) {
    return member;
  }
  return {
    ...member,
    menuTree: mockUsersMeMenuTree(member.menuTree),
  };
}

/** 退出当前登录会话。 */
export async function logoutApi(): Promise<void> {
  await http.delete<null>(AUTH_API.logout);
}
