import type { AxiosRequestConfig } from 'axios';

/** 仅保留历史认证元信息，不创建网络客户端。 */
export const requestConfig = { token: '' };
/** 兼容已有流程入口；本地设计不使用该值发起请求。 */
export function setToken(token: string) {
    requestConfig.token = token;
}

/** 历史真实接口入口已退役；工作台使用 demo 模块的本地业务数据。 */
export function get<T = any>(url: string, data?: any, config?: AxiosRequestConfig) {
    throw new Error('UI branch uses only the local demo workflow');
}

/** 历史真实接口入口已退役；工作台使用 demo 模块的本地业务数据。 */
export function post<T = any>(url: string, data?: any, config?: AxiosRequestConfig) {
    throw new Error('UI branch uses only the local demo workflow');
}

/** 历史真实接口入口已退役；工作台使用 demo 模块的本地业务数据。 */
export function put<T = any>(url: string, data?: any, config?: AxiosRequestConfig) {
    throw new Error('UI branch uses only the local demo workflow');
}
