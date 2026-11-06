import { withBase } from "vitepress";

/** 本站简化画布模型，不等价于正式 API 标注快照。 */
export interface Annotation {
  annotationId: string;
  name: string;
  label: string;
  visible: boolean;
  note: string;
}
/** 保留原始业务校验状态与参与者身份，data 由用途决定。 */
export interface Receipt {
  status: boolean;
  message: string;
  data?: unknown;
  iframeId: number;
  platformType: string;
}
/** 未验证载荷保持 unknown，在消费消息时按业务规则收窄。 */
export interface BusinessMessage {
  type: string;
  payload?: unknown;
}
export type PanelType =
  | "label"
  | "property"
  | "qc"
  | "qc-history"
  | "modal"
  | "object";
/** 仅声明本站消费的发布接口，避免将业务应用源码打包到文档。 */
export interface ScenarioClient {
  createIframe(
    url: string,
    options: { type: PanelType; container: HTMLElement; title: string },
  ): HTMLIFrameElement;
  removeIframe(iframe: HTMLIFrameElement): void;
  syncAnnotations(payload: {
    action: string;
    annotation?: Annotation;
    annotations?: Annotation[];
  }): void;
  post(type: string, payload: unknown, options?: { target: string }): void;
  collectData(
    purpose: string,
    options?: { handshakeTimeout: number; receiptTimeout: number },
  ): Promise<Receipt[]>;
  setTheme(theme: string): void;
  destroy(): void;
}
/** 平台演示只使用通信能力，不暴露任何真实写入入口。 */
export interface PlatformClient {
  post(type: string, payload: unknown, options?: { target: string }): void;
  postToPlatform(target: string, type: string, payload: unknown): void;
  activateAnnotation(id: string): void;
  destroy(): void;
}
/** 浏览器模块的构造契约；实例生命周期由宿主掌管。 */
interface ScenarioModule {
  ScenarioMessageClient: new (options: {
    params: { taskId: string; itemId: string; mode: string };
    log: boolean;
    onMessage(message: BusinessMessage): void;
    onAnnotationActive(id: string): void;
    onAnnotationsRemove?(ids: string[]): void;
  }) => ScenarioClient;
}
/** 收集回调返回演示数据，不能直接交给正式持久化方法。 */
interface PlatformModule {
  PlatformMessageClient: new (options: {
    type: string;
    log: boolean;
    onMessage(message: BusinessMessage): void;
    onContextChange(context: { theme: string }): void;
    collectHandlers: Record<
      string,
      () => { status: boolean; message: string; data: unknown }
    >;
  }) => PlatformClient;
}
/** 保持浏览器原生加载 public 产物，避免 Vite 将静态文件作为源码转换。 */
export async function loadScenario(): Promise<ScenarioModule> {
  const url = new URL(
    withBase("/sdk/scenario-client.es.js"),
    window.location.origin,
  );
  const sdk = await import(/* @vite-ignore */ url.href);
  if (typeof sdk.ScenarioMessageClient !== "function")
    throw new Error("Scenario SDK 产物缺失，请重新运行 yarn prepare:sdk");
  return sdk;
}
/** 演示平台构建只导出真实通信客户端，不导入业务应用。 */
export async function loadPlatform(): Promise<PlatformModule> {
  const url = new URL(
    withBase("/sdk/demo-platform.es.js"),
    window.location.origin,
  );
  const sdk = await import(/* @vite-ignore */ url.href);
  if (typeof sdk.PlatformMessageClient !== "function")
    throw new Error("平台通信产物缺失，请重新运行 yarn prepare:sdk");
  return sdk;
}
/** 验证跨 iframe 演示快照，防止非法消息破坏本地渲染。 */
export function readAnnotations(value: unknown): Annotation[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.every(
    (item: unknown) =>
      isRecord(item) &&
      typeof item.annotationId === "string" &&
      typeof item.name === "string" &&
      typeof item.label === "string" &&
      typeof item.note === "string" &&
      typeof item.visible === "boolean",
  )
    ? value
    : undefined;
}
/** 消息边界只接受普通对象，数组和空值不进入字段读取。 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
/** 重连恢复独立的初始数据；不伪装后端查询结果。 */
export function initialAnnotations(): Annotation[] {
  return ["车辆", "行人"].flatMap((label, group) =>
    [1, 2].map((index) => ({
      annotationId: `${group + 1}-${index}`,
      name: `${label} ${index}`,
      label,
      visible: true,
      note: "",
    })),
  );
}
