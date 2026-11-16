/** 场景 iframe 支持的业务场景类型。 */
export const SCENARIO_TYPES = [
  "demo",
  "road",
  "health",
  "2d",
  "embodied",
] as const;

/** 场景 iframe 的页面模式，决定当前面板的主要交互职责。 */
export const SCENARIO_MODES = ["annotation", "quality", "view"] as const;

/** 布局中允许注册的通用面板标识。 */
export const SCENARIO_PANEL_IDS = [
  "label",
  "object",
  "property",
  "qc",
  "qc-history",
  "custom",
] as const;

/** 场景工作台与通用平台之间的消息通道标识。 */
export const SCENARIO_MESSAGE_CHANNEL = "scenario-annotation" as const;

/** 当前消息协议版本，用于拒绝不兼容的 iframe 消息。 */
export const SCENARIO_PROTOCOL_VERSION = "1.0" as const;

/** 场景向平台 iframe 下发上下文时允许使用的主题。 */
export const SCENARIO_CONTEXT_THEMES = ["light", "dark"] as const;

/** 内置业务端点提示，允许扩展自定义身份；platform 表示所有已登记的平台 iframe。 */
export const SCENARIO_MESSAGE_ENDPOINTS = [
  "scenario",
  "platform",
  "label",
  "object",
  "property",
  "qc",
  "qc-history",
  "modal",
] as const;

/** 入口缺少必要参数时展示的统一提示文案。 */
export const SCENARIO_MISSING_PARAMS_MESSAGE =
  "暂无数据，无法打开面板，缺少必须参数";

/** 场景布局默认配置，供解析失败或未配置布局时使用。 */
export const DEFAULT_SCENARIO_LAYOUT_ID = "default" as const;
