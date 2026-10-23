export type { HeartbeatBody } from "./config";

// 平台入口只转导出 HTTP 接口，不执行通道选择。
export { default } from "./http";
