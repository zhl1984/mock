// 独立 Scenario SDK 入口；实现继续维护在场景通讯模块，此处只负责统一发布入口。
export * from "@/views/scenario-iframe/messages/scenario.js";
// 可选业务会话由宿主显式创建；原 SDK 和 2D 默认行为保持不变。
export * from "@/views/scenario-iframe/layouts/common/business/session";
// 道路几何保持在 road，SDK 只发布纯数据转换，不携带 PC 渲染依赖。
export * from "@/views/scenario-iframe/layouts/road/pc/objectCodec";
