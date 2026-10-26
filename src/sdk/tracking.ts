// 独立 SDK 入口不自动采集事件或创建计时器。
export * from "@/utils/tracking";
export type { HeartbeatBody } from "@/api/tracking/config";

// 发布入口使用工具层装配默认服务，API 模块自身只导出接口。
export const service = preferBeacon(beacon, http);
import beacon from "@/api/tracking/beacon";
import http from "@/api/tracking/sdk";
import { preferBeacon } from "@/utils/tracking/service";
