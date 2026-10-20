import type {
  ActionPhase,
  ActionActor,
  ActionResult,
  Visibility,
  TargetState,
  InteractionEvent,
} from "./types";

// 与保存快照一致的业务枚举，供各个标注面板共享。
export const actionLabelOptions = [
  "定位商品",
  "抓取商品",
  "提起商品",
  "移向货架",
  "对准挂钩",
  "挂放商品",
  "释放商品",
  "调整姿态",
];
export const phaseOptions: ActionPhase[] = [
  "接近",
  "接触",
  "抓取",
  "搬运",
  "对准",
  "释放",
  "放置",
];
export const actorOptions: ActionActor[] = [
  "左手",
  "右手",
  "双手",
  "机械臂",
  "未知",
];
export const resultOptions: ActionResult[] = [
  "进行中",
  "成功",
  "失败",
  "中断",
  "无法判断",
];
export const visibilityOptions: Visibility[] = [
  "清晰",
  "部分遮挡",
  "严重遮挡",
  "不可见",
];
export const targetStateOptions: TargetState[] = [
  "货架上",
  "被抓取",
  "搬运中",
  "已放置",
  "未知",
];
export const eventTypeOptions: InteractionEvent["type"][] = [
  "接近",
  "接触开始",
  "抓取开始",
  "抓取完成",
  "提起",
  "对准",
  "释放",
  "放置完成",
];
