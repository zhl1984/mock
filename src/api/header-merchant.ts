import { message } from "ant-design-vue";
import http from "@/api/http";
import { i18n } from "@/locales";

/** 前端账号展示模型，协议字段由 API 层完成转换。 */
export interface HeaderMerchant {
  /** 切换目标为用户账号 ID，不可使用商户 ID 替代。 */
  userId: number;
  /** 仅标识账号归属，后端按同手机号关系校验切换权限。 */
  merchantId: number;
  name: string;
  contact: string;
  loginName: string;
}
export interface SwitchableAccountQuery {
  pageNo: number;
  pageSize: number;
  /** 仅搜索商户名称，API 统一 trim，空白不作为筛选条件。 */
  keyword?: string;
}
export interface SwitchableAccountResult {
  /** 固定顶部账号不受搜索条件和列表分页影响。 */
  currentAccount: HeaderMerchant;
  pageNo: number;
  pageSize: number;
  total: number;
  /** 包含符合条件的当前账号，前端不再过滤，避免破坏服务端分页。 */
  list: HeaderMerchant[];
}
/** 后端关联账号协议，不直接作为组件的展示数据。 */
interface AccountResponse {
  userId: number;
  merchantId: number;
  merchantName: string;
  userName: string;
  loginName: string;
}
interface AccountPageResponse {
  currentAccount?: AccountResponse | null;
  accountPage?: {
    pageNo: number;
    pageSize: number;
    total: number;
    list?: AccountResponse[] | null;
  } | null;
}
interface BusinessResponse<T> {
  code: string | number;
  message?: string;
  data?: T | null;
}
/** 兼容响应外层消息，业务错误优先使用内层 message。 */
interface AccountApiResponse<T> {
  data?: BusinessResponse<T>;
  message?: string;
}
/** 业务失败只提示一次，HTTP rejected 错误保留全局 Axios 处理。 */
function fail(text: string): never {
  message.error(text);
  throw new Error(text);
}
/** 校验账号 ID 并转换展示字段，避免畸形记录生成错误切换目标。 */
function toMerchant(
  account: AccountResponse | null | undefined,
): HeaderMerchant {
  if (
    !account ||
    !Number.isSafeInteger(account.userId) ||
    account.userId <= 0
  ) {
    return fail(i18n.global.t("header.merchant.loadFailed"));
  }
  return {
    userId: account.userId,
    merchantId: account.merchantId,
    name: account.merchantName ?? "",
    contact: account.userName ?? "",
    loginName: account.loginName ?? "",
  };
}
/** 按商户名称分页查询关联账号，返回固定当前账号与独立分页结果。 */
export async function getSwitchableAccountsApi(
  query: SwitchableAccountQuery,
): Promise<SwitchableAccountResult> {
  const fallback = i18n.global.t("header.merchant.loadFailed");
  const response: AccountApiResponse<AccountPageResponse> = await http.get<
    BusinessResponse<AccountPageResponse>
  >("/auth/switchable-accounts", {
    params: { ...query, keyword: query.keyword?.trim() || undefined },
    // 新接口处于联调期，尚未部署时停留当前页面供重试。
    redirectOnNotFound: false,
  });
  const result = response?.data;
  if (String(result?.code) !== "0") {
    return fail(result?.message || response?.message || fallback);
  }
  const page = result?.data?.accountPage;
  // 缺失整个分页结构属于契约错误，不能伪装成有效的空列表。
  if (
    !page ||
    !Number.isInteger(page.pageNo) ||
    page.pageNo < 1 ||
    !Number.isInteger(page.pageSize) ||
    page.pageSize < 1 ||
    !Number.isSafeInteger(page.total) ||
    page.total < 0 ||
    (page.list != null && !Array.isArray(page.list))
  ) {
    return fail(fallback);
  }
  return {
    currentAccount: toMerchant(result?.data?.currentAccount),
    pageNo: page.pageNo,
    pageSize: page.pageSize,
    total: page.total,
    list: (page.list ?? []).map(toMerchant),
  };
}
/** 使用目标用户 ID 切换 Cookie；成功允许 data=null，不读取 Token 或跳转地址。 */
export async function switchAccountApi(targetUserId: number): Promise<void> {
  const response: AccountApiResponse<null> = await http.post<
    BusinessResponse<null>
  >("/auth/switch-account", { targetUserId }, { redirectOnNotFound: false });
  // 成功只以业务码判断，不能要求响应 data 非空。
  if (String(response?.data?.code) !== "0") {
    fail(
      response?.data?.message ||
        response?.message ||
        i18n.global.t("header.merchant.switchFailed"),
    );
  }
}
