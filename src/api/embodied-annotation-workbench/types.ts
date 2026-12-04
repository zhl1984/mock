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
export type TargetState = "货架上" | "被抓取" | "搬运中" | "已放置" | "未知";
export type QualityIssueLevel = "error" | "warning";
/** 具身项目运行模式：sop 沿用闭合模板；open-vocabulary 为去模板化开放词表。 */
export type EmbodiedMode = "sop" | "open-vocabulary";
/** 开放模式下片段质量清洗结论。 */
export type ActionQualityStatus = "valid" | "failed" | "skip";
/** 开放模式下工作台标配的 2D 框角色分类。 */
export type TargetRoleKind = "effector" | "object";
/** 样本视角定义：一期支持头/腕/第三人称多视角同步播放与局部聚焦。 */
export type EmbodiedCameraView = {
  id: string;
  label: string;
  role: "head" | "left_wrist" | "right_wrist" | "third_person";
  url: string;
  /** 本地演示复用单一视频流时用于模拟腕部裁切放大视角。 */
  viewportCrop?: "full" | "left_wrist" | "right_wrist";
};
/** 与视频毫秒对齐的机械臂左右夹爪开合度采样点（0 闭合 ~ 1 张开）。 */
export type GripperSamplePoint = {
  timeMs: number;
  left: number;
  right: number;
};

/** 属性值保留 JSON 原始结构；undefined 表示尚未填写，不伪造默认答案。 */
export type AttributeValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | AttributeValue[]
  | { [key: string]: AttributeValue };
export type AttributeValues = Record<string, AttributeValue>;

/** 与标签编辑器存储协议一致，API 模型不依赖页面实现。 */
export type WorkbenchAttribute = {
  /** ID 用作答案键，显示名与导出名分别用于界面和下游数据。 */
  id: string;
  displayName: string;
  exportName: string;
  type: "number" | "text" | "date" | "boolean" | "enum" | "json";
  /** 未配置默认值时保持缺失；枚举默认项由 children.isDefault 指定。 */
  defaultValue?: number | string | boolean;
  /** 数字上下界包含边界，unit 仅为展示单位，不改变原始数值。 */
  min?: number;
  max?: number;
  unit: string;
  /** 只读控制交互，必填控制提交；只读属性仍需满足已配置的必填规则。 */
  readonly: boolean;
  required: boolean;
  optionsMultiple: boolean;
  /** 枚举答案保存 value，不能以随语言变化的显示名替代。 */
  children: {
    id: string;
    displayName: string;
    exportName: string;
    value: string;
    description: string;
    isDefault: boolean;
  }[];
};

/** 对象标签与整段标签共享现有编辑器标签结构。 */
export type WorkbenchLabel = {
  /** 具身动作与画面对象按模板稳定作用域区分。 */
  scope?: "segment" | "object";
  id: string;
  displayName: string;
  exportName: string;
  color: string;
  /** 全局标签可以没有绘制工具，不能据此删除该标签。 */
  tool?: string;
  exampleImageName?: string;
  attributes: WorkbenchAttribute[];
  /** 保留编辑器完整协议，当前对象属性不混入关键点属性。 */
  keypointAttributes: WorkbenchAttribute[];
  constraintMode: "standard" | "range";
  constraints: {
    /** 约束保持编辑器的字符串区间结构，不在工作台中转换单位。 */
    length: [string, string];
    width: [string, string];
    area: [string, string];
    points: [string, string];
  };
};

/** 完整保存模板，不从样本类别反向推测标签候选。 */
export type WorkbenchTemplate = {
  editorKind?: "embodied";
  /** 开放词表模式下使用内置手/物标配框与开放动词，无需外部闭合动作模板。 */
  embodiedMode?: EmbodiedMode;
  name: string;
  labels: WorkbenchLabel[];
  /** 全局标签答案属于整段素材，不复制到动作或每个目标中。 */
  globalLabels: WorkbenchLabel[];
  modelMatchingEnabled: boolean;
  /** 未映射模型标签时仍保留该标签的映射条目。 */
  modelLabelMatches: { labelId: string; modelLabel: string | undefined }[];
};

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
  /** 用户明确复用已有身份时才为true；旧帧与新绘框默认无关联选择。 */
  associated?: boolean;
};

export type TargetObject = {
  id: string;
  /** 稳定模板身份为新增字段，旧目标可在加载时按明确别名迁移。 */
  labelId?: string;
  /** 开放模式下标配手/物框分类。 */
  roleKind?: TargetRoleKind;
  /** 多视角绘框所属相机 ID；单视角默认留空。 */
  cameraId?: string;
  /** 标注来源（人工手标 / AI 辅助），不阻塞编辑修改。 */
  source?: "manual" | "ai";
  /** 属性可缺失，不能为旧快照自动填写未配置的答案。 */
  attributes?: AttributeValues;
  /** 开放模式下用户自由补充的对象级自定义属性。 */
  customAttributes?: Record<string, string>;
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
  /** 问题定位使用稳定 ID，避免界面解析本地化提示或依赖数组位置。 */
  actionId?: string;
  targetId?: string;
  field?: string;
};

export type ActionSegment = {
  /** 动作类别和答案由当前绑定模板驱动，旧样本载入时迁移。 */
  labelId?: string;
  attributes?: AttributeValues;
  /** 开放模式下用户自由补充的片段级自定义属性。 */
  customAttributes?: Record<string, string>;
  /** 开放词表原子动词与自由自然语言描述（Narration）。 */
  verb?: string;
  narration?: string;
  /** 片段级清洗结论与失败原因（用于数据筛选与失败恢复样本识别）。 */
  qualityStatus?: ActionQualityStatus;
  failReason?: string;
  /** 区分人工新建与 AI 预切分片段。 */
  source?: "manual" | "ai";
  id: string;
  code: string;
  label: string;
  actor: ActionActor;
  phase: ActionPhase;
  startMs: number;
  endMs: number;
  result: ActionResult;
  description: string;
  observableFact: string;
  targetIds: string[];
  /** 按片段排除单条共享绘框，旧快照缺失时沿用时间范围内全部关键帧。 */
  targetFrameExclusions?: Record<string, number[]>;
  /** 历史事件继续保存以兼容旧结果，但不产生新的事件编辑要求。 */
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

/** 任务素材元数据，FPS由数据源提供；图集必须与该素材匹配。 */
export interface EmbodiedVideo {
  mediaId: string;
  url: string;
  width: number;
  height: number;
  thumbnailAtlas?: {
    url: string;
    columns: number;
    rows: number;
    frameCount: number;
  };
}
/** 项目/任务内明确绑定的样本，替换视频使用独立mediaId保留旧结果。 */
export interface EmbodiedVideoSample extends EmbodiedVideo {
  itemId: string;
  durationMs: number;
  fps: number;
}

export type EmbodiedEpisode = {
  video?: EmbodiedVideo;
  /** 区分传统 SOP 模板与开放词表多视角标注模式。 */
  embodiedMode?: EmbodiedMode;
  /** 多视角同步视频列表与机械臂夹爪时序采样。 */
  cameras?: EmbodiedCameraView[];
  gripperSeries?: GripperSamplePoint[];
  /** 样本常见物体词表，供工作台标配 2D 框命名自动补全联想。 */
  objectLexicon?: string[];
  /** 整段环境描述与可用性评级（A 高质量 / B 需微调 / C 弃用）。 */
  environment?: string;
  episodeRating?: "A" | "B" | "C";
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
  /** 迁移字段保持可选，旧快照无需补造任务结论或属性。 */
  taskOutcome?: "已完成" | "未完成" | "无法判断";
  /** 任务备注与动作描述分别存储，避免整段编辑覆盖局部标注。 */
  taskNote?: string;
  /** 第一层键为全局标签 ID，第二层键为属性 ID。 */
  globalAttributes?: Record<string, AttributeValues>;
  /** 开放模式下用户自由补充的整段级自定义属性。 */
  customAttributes?: Record<string, string>;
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
