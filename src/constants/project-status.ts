/**
 * 数据总览与项目总览的项目状态分布共用色。
 * key 与接口状态 code 一致，避免两页各自维护后色值漂移。
 */
export const projectStatusColors: Record<string, string> = {
  /** 待开始 */
  PENDING: "#8c8c8c",
  /** 处理中 */
  PROCESSING: "#fadb14",
  /** 进行中 */
  RUNNING: "#1677ff",
  /** 已完成 */
  COMPLETED: "#52c41a",
  /** 异常 */
  FAILED: "#ff4d4f",
};

/** 接口新增、尚未约定的状态使用中性灰，不套用进行中或异常色。 */
export const PROJECT_STATUS_FALLBACK_COLOR = "#8c8c8c";
