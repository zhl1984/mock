import "axios";
import type { InternalAxiosRequestConfig } from "axios";

export type AutoCancelKeyFactory = (
  config: InternalAxiosRequestConfig,
) => string;
export type AutoCancelOption = boolean | string | AutoCancelKeyFactory;

declare module "axios" {
  interface AxiosRequestConfig {
    autoCancel?: AutoCancelOption;
    skipAuth?: boolean;
    skipError?: boolean;
    /** 资源不存在时由业务页展示错误，不跳转404；不影响401登录处理。 */
    skipNotFoundRedirect?: boolean;
  }

  interface InternalAxiosRequestConfig {
    autoCancel?: AutoCancelOption;
    autoCancelController?: AbortController;
    autoCancelKey?: string;
    skipAuth?: boolean;
    skipError?: boolean;
    skipNotFoundRedirect?: boolean;
  }
}

export {};
