import http from "./http";

export type LoginPayload = {
  loginName: string;
  loginPassword: string;
};

export type LoginResult = {
  token?: string;
  user?: MemberInfo;
};

type ApiResult<T> = {
  code: string;
  message?: string;
  data: T;
};

export type MemberRoleCode = "ADMIN" | "CONFIGURATOR" | "LABELER" | string;

export type MemberInfo = {
  userId: number;
  loginName: string;
  userName: string;
  phone?: string;
  email?: string;
  roleId: number;
  roleCode: MemberRoleCode;
  roleName: string;
  status: number;
};

const AUTH_API = {
  login: "/member/login",
  info: "/member/info",
  logout: "/member/logout",
} as const;

/** 使用账号和密码登录，由服务端写入 HttpOnly Cookie 并返回可选用户资料。 */
export async function loginApi(data: LoginPayload): Promise<LoginResult> {
  const response = await http.post<ApiResult<LoginResult>>(AUTH_API.login, data, {
    skipAuth: true,
  });
  return response.data.data;
}

/** 获取当前登录用户的完整资料。 */
export async function getMemberInfoApi(): Promise<MemberInfo> {
  const response = await http.get<ApiResult<MemberInfo>>(AUTH_API.info, {
    skipError: true,
  });
  return response.data.data;
}

/** 退出当前登录会话。 */
export async function logoutApi(): Promise<void> {
  await http.post<null>(AUTH_API.logout);
}
