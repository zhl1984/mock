export type ActionStatus =
  | "待标注"
  | "待完善"
  | "编辑中"
  | "已保存"
  | "待复核"
  | "已完成"
  | "已退回"
  | "已跳过";
export type ActionActor = "左手" | "右手" | "双手" | "机械臂" | "未知";
export type ActionPhase =
  | "接近"
  | "接触"
  | "抓取"
  | "搬运"
  | "对准"
  | "释放"
  | "放置";
export type ActionResult = "进行中" | "成功" | "失败" | "中断" | "无法判断";
export type Visibility = "清晰" | "部分遮挡" | "严重遮挡" | "不可见";
export type TargetState = "货架上" | "被抓取" | "搬运中" | "已放置" | "未知";
export type QualityIssueLevel = "error" | "warning";

export type BoundingBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type TargetKeyframe = {
  frame: number;
  timeMs: number;
  box: BoundingBox;
  visible: boolean;
};

export type TargetObject = {
  id: string;
  trackId: string;
  category: string;
  name: string;
  state: TargetState;
  occlusion: number;
  truncated: boolean;
  keyframes: TargetKeyframe[];
};

export type InteractionEvent = {
  id: string;
  type:
    | "接近"
    | "接触开始"
    | "抓取开始"
    | "抓取完成"
    | "提起"
    | "对准"
    | "释放"
    | "放置完成";
  frame: number;
  timeMs: number;
  targetId?: string;
  actor?: ActionActor;
};

export type QualityIssue = {
  id: string;
  level: QualityIssueLevel;
  type: "时间边界" | "目标框" | "动作语义" | "描述不完整" | "多模态";
  message: string;
  frame?: number;
  resolved: boolean;
  note?: string;
};

export type ActionSegment = {
  id: string;
  code: string;
  label: string;
  actor: ActionActor;
  phase: ActionPhase;
  startMs: number;
  endMs: number;
  result: ActionResult;
  visibility: Visibility;
  confidence: number;
  description: string;
  observableFact: string;
  inference: string;
  targetIds: string[];
  events: InteractionEvent[];
  status: ActionStatus;
  issues: QualityIssue[];
};

export type MediaChannel = {
  key: "rgb" | "depth" | "trajectory" | "joint-state";
  label: string;
  type: "video" | "heatmap" | "plot" | "status";
};

export type SaveState = "已保存" | "正在保存" | "保存失败" | "本地离线编辑";
export type QualityState =
  | "未提交"
  | "待校验"
  | "校验失败"
  | "质检中"
  | "已通过"
  | "已退回";

export type EmbodiedEpisode = {
  id: string;
  taskName: string;
  taskDescription: string;
  scene: "具身智能";
  source: "第一视角 RGB 视频";
  durationMs: number;
  fps: number;
  resolution: string;
  annotator: string;
  version: string;
  actions: ActionSegment[];
  targets: TargetObject[];
  media: MediaChannel[];
  saveState: SaveState;
  qualityState: QualityState;
};

/** URL 中明确携带的工作台归属，所有快照按这三个 ID 隔离。 */
export interface WorkbenchContext {
  projectId: string;
  taskId: string;
  itemId: string;
}
/** 已保存快照保留保存时间和提交状态，草稿操作不会伪造成功时间。 */
export interface EpisodeSnapshot {
  episode: EmbodiedEpisode;
  savedAt: string | null;
}
