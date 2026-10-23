import http from "@/api/http";
import { createTrackingService } from "./config";

/** 平台 HTTP 接口实现；通道选择由调用方通过 tracking 工具装配。 */
const service = createTrackingService((url, data) =>
  http.post(url, data, {
    // 埋点失败不打断用户操作。
    skipError: true,
    // 相同目标的多个活动必须独立发送。
    autoCancel: false,
    // 不根据响应状态触发全局登录或错误处理。
    validateStatus: () => true,
  }),
);

export default service;
