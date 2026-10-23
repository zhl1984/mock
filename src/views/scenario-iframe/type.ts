import type { Component } from "vue";

import type {
  SCENARIO_MODES,
  SCENARIO_MESSAGE_ENDPOINTS,
  SCENARIO_CONTEXT_THEMES,
  SCENARIO_PANEL_IDS,
  SCENARIO_PROTOCOL_VERSION,
  SCENARIO_TYPES,
} from "./config";

/** 场景 iframe 支持的场景类型。 */
export type ScenarioType = (typeof SCENARIO_TYPES)[number];

/** 场景 iframe 页面模式。 */
export type ScenarioMode = (typeof SCENARIO_MODES)[number];

/** 布局中可渲染的面板标识。 */
export type ScenarioPanelId = (typeof SCENARIO_PANEL_IDS)[number];

/** 消息协议中的业务来源或目标。 */
export type ScenarioMessageEndpoint =
  (typeof SCENARIO_MESSAGE_ENDPOINTS)[number];

/** 场景统一下发给平台 iframe 的主题值。 */
export type ScenarioContextTheme = (typeof SCENARIO_CONTEXT_THEMES)[number];

/** 场景统一下发给平台 iframe 的展示上下文。 */
export interface ScenarioContext {
  theme: ScenarioContextTheme;
  locale: string;
}

/** 场景 iframe 的 URL 上下文。 */
export interface ScenarioRouteContext {
  scenarioType: ScenarioType;
  taskId: string;
  itemId: string;
  layoutId: string;
  mode: ScenarioMode;
}

/** 对象面板允许执行的场景操作。 */
export type ScenarioObjectAction =
  | "delete"
  | "merge"
  | "rename"
  | "relationChange";

/** iframe 布局在场景中的具体业务通信身份。 */
export type ScenarioPlatformType = Exclude<
  ScenarioMessageEndpoint,
  "scenario" | "platform"
>;

/** 布局业务事件到跨 iframe 消息的受控映射。 */
export interface ScenarioLayoutMessageEvent {
  type: string;
  target?: ScenarioMessageEndpoint;
  request?: boolean;
}

/** 场景消息管理器向布局组件提供的通用通信注册能力。 */
export interface ScenarioLayoutMessageProps {
  registerCollector?: ScenarioRegisterCollector;
  registerMessageHandler?: ScenarioRegisterMessageHandler;
}

/** 布局按需订阅可信业务消息，返回卸载时使用的注销函数。 */
export type ScenarioRegisterMessageHandler = (
  handler: (message: ScenarioMessage<string>) => void,
) => () => void;

/** 收集用途由场景与平台自行约定，预定义业务用途不限制自定义字符串。 */
export type ScenarioCollectPurpose = string;
export type ScenarioCollectHandler = (request: {
  purpose: ScenarioCollectPurpose;
}) => ScenarioCollectResponse | Promise<ScenarioCollectResponse>;
/** 注册返回注销函数，布局卸载后不再接受新请求。 */
export type ScenarioRegisterCollector = (
  purpose: ScenarioCollectPurpose,
  handler: ScenarioCollectHandler,
) => () => void;

/** 场景布局配置，component 负责组合模板与布局级业务编排。 */
export interface ScenarioLayoutConfig {
  scenarioType: ScenarioType;
  layoutId: string;
  platformType: ScenarioPlatformType;
  component: Component;
  messageEvents?: Record<string, ScenarioLayoutMessageEvent>;
}

/** 单个场景导出的布局集合。 */
export type ScenarioLayoutCollection = Record<string, ScenarioLayoutConfig>;

/** 全部场景布局注册表。 */
export type ScenarioLayoutRegistry = Record<
  ScenarioType,
  ScenarioLayoutCollection
>;

/** 场景新增标注的最小业务模型。 */
export interface ScenarioAnnotation {
  annotationId: string;
  annotationName: string;
  annotation: Record<string, unknown>;
  /** 场景绘制对象的可见状态；缺省值按可见处理。 */
  visible?: boolean;
}

/** 场景标注全量同步的业务动作。 */
export type ScenarioAnnotationSyncAction =
  | "add"
  | "update"
  | "delete"
  | "active"
  | "sync";

/** 场景发送给平台的标注变更与完整快照。 */
export type ScenarioAnnotationsSyncPayload =
  | {
      action: "sync";
      annotations: ScenarioAnnotation[];
      annotation?: ScenarioAnnotation;
    }
  | {
      action: Exclude<ScenarioAnnotationSyncAction, "sync">;
      annotation: ScenarioAnnotation;
      annotations?: ScenarioAnnotation[];
    };

/** 标签面板中用于同步的标签展示项。 */
export interface ScenarioLabelPanelLabel {
  id: number;
  label: string;
  /** layout 按所属对象聚合，模板不读取对象集合。 */
  objectCount?: number;
  visible?: boolean;
}

/** 标签面板中用于同步的对象展示项。 */
export interface ScenarioLabelPanelObject {
  id: string | number;
  label: string;
  annotations: Array<string | number>;
  form: Record<string, unknown>;
  labelKey: number;
  /** 公共对象模板的显隐状态；未提供时兼容旧数据并按可见处理。 */
  visible?: boolean;
}

/** 平台单向同步的状态包装；data 的业务类型由发送面板明确指定。 */
export interface ScenarioAnnotationState<TData = unknown> {
  status: boolean;
  errorMessage: string;
  data: TData;
}

/** 标签面板状态包装中 data 的完整业务模型。 */
export interface ScenarioLabelPanelState {
  labelId: number | null;
  labels: ScenarioLabelPanelLabel[];
  objectId: string | number | null;
  objects: ScenarioLabelPanelObject[];
  annotationId: string | number | null;
  annotations: ScenarioAnnotation[];
}

/** iframe 收集结果中的字段错误。 */
export interface ScenarioCollectError {
  field?: string;
  message: string;
}

/** 参与收集的 iframe 返回的业务数据。 */
export interface ScenarioCollectResponse {
  valid?: boolean;
  data?: unknown;
  errors?: ScenarioCollectError[];
}

/** 场景协议中使用的消息类型基础结构。 */
export interface ScenarioMessage<TType extends string, TPayload = unknown> {
  channel: typeof import("./config").SCENARIO_MESSAGE_CHANNEL;
  protocolVersion: typeof SCENARIO_PROTOCOL_VERSION;
  source: ScenarioMessageEndpoint;
  target: ScenarioMessageEndpoint;
  type: TType;
  payload?: TPayload;
  receiptId?: string;
  handshakeId?: string;
}

/** 收集请求发送给所有嵌入的 iframe。 */
export type ScenarioCollectRequest = ScenarioMessage<
  "COLLECT_DATA",
  { purpose: ScenarioCollectPurpose }
>;
