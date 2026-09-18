import type { CSSProperties, Component } from "vue";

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

/** 标签面板配置。 */
export interface ScenarioLabelPanelProps {
  flat?: boolean;
}

/** 对象面板配置。 */
export interface ScenarioObjectPanelProps {
  actions?: ScenarioObjectAction[];
}

/** 属性、质检和历史面板当前没有额外配置。 */
export type ScenarioEmptyPanelProps = Record<string, never>;

/** 不同面板 ID 对应的受控配置，避免布局 JSON 任意传入组件参数。 */
export interface ScenarioPanelPropsMap {
  label: ScenarioLabelPanelProps;
  object: ScenarioObjectPanelProps;
  property: ScenarioEmptyPanelProps;
  qc: ScenarioEmptyPanelProps;
  "qc-history": ScenarioEmptyPanelProps;
}

/** 布局节点可使用的插槽配置。 */
export interface ScenarioLayoutSlot {
  name: string;
  component: Component;
  props?: Record<string, unknown>;
  className?: string;
  style?: CSSProperties;
}

/** 布局面板节点，children 只允许嵌套受控的面板节点。 */
export type ScenarioLayoutNode<K extends ScenarioPanelId = ScenarioPanelId> = {
  id: K;
  component: Component;
  className?: string;
  style?: CSSProperties;
  props?: ScenarioPanelPropsMap[K];
  slots?: ScenarioLayoutSlot[];
};

/** 场景布局配置，className 仅用于页面根容器的样式变体。 */
export interface ScenarioLayoutConfig {
  scenarioType: ScenarioType;
  layoutId: string;
  className?: string;
  style?: CSSProperties;
  layout: ScenarioLayoutNode[];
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
}

/** 场景收集请求的模式。 */
export type ScenarioCollectMode = "save" | "submit";

/** iframe 收集结果中的字段错误。 */
export interface ScenarioCollectError {
  field?: string;
  message: string;
}

/** 参与收集的 iframe 返回的业务数据。 */
export interface ScenarioCollectResponse {
  collect: true;
  valid: boolean;
  data?: Record<string, unknown>;
  errors?: ScenarioCollectError[];
}

/** 不参与收集的 iframe 返回的明确标识。 */
export interface ScenarioNonCollectResponse {
  collect: false;
}

/** 场景协议中使用的消息类型基础结构。 */
export interface ScenarioMessage<TType extends string, TPayload = unknown> {
  channel: typeof import("./config").SCENARIO_MESSAGE_CHANNEL;
  protocolVersion: typeof SCENARIO_PROTOCOL_VERSION;
  source: ScenarioMessageEndpoint;
  target: ScenarioMessageEndpoint;
  type: TType;
  payload?: TPayload;
}

/** 收集请求发送给所有嵌入的 iframe。 */
export type ScenarioCollectRequest = ScenarioMessage<
  "COLLECT_REQUEST",
  { mode: ScenarioCollectMode }
>;
