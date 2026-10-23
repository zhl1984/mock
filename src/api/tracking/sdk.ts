import http from "@/api/http-sdk";
import { createTrackingService } from "./config";

/** SDK HTTP 发送实现，不依赖平台 UI、Router 或 Store。 */
const service = createTrackingService((url, data) =>
  http.post(url, data, {
    // 不取消同一路径下其他活动的独立心跳。
    autoCancel: false,
  }),
);

export default service;
