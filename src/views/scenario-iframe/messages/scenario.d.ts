import type {
  ScenarioCollectPurpose,
  ScenarioContext,
  ScenarioMessage,
  ScenarioMessageEndpoint,
  ScenarioPlatformType,
} from "../type";
import type { PlatformMessagePostOptions } from "./platform";

/** 每个参与收集的 iframe 独立返回一项，避免同类型平台互相覆盖。 */
export interface ScenarioCollectedData {
  iframeId: number;
  platformType: ScenarioPlatformType;
  data: unknown;
}

/** 未接入 API 时 success 仅代表参数输出完成，快照同时返回供调用方检查。 */
export interface ScenarioPersistenceResult {
  success: boolean;
  message: string;
  snapshot?: unknown;
}

/** 纯请求层，不触发收集或修改模板已格式化的数据。 */
export interface ScenarioApi {
  /** 暂存指定数据。 */
  saveAnnotationDraft(data: unknown): Promise<ScenarioPersistenceResult>;
  /** 提交指定标注数据。 */
  submitAnnotations(data: unknown): Promise<ScenarioPersistenceResult>;
  /** 提交指定质检数据。 */
  submitQuality(data: unknown): Promise<ScenarioPersistenceResult>;
}

/** 场景 SDK 的对外初始化参数。 */
export interface ScenarioMessageClientOptions {
  log?: boolean;
  context?: Partial<ScenarioContext>;
  onAnnotationsRemove?: (annotationIds: string[]) => void;
  onAnnotationActive?: (annotationId: string) => void;
  onMessage?: (message: ScenarioMessage<string>) => void;
}

/** 场景调度客户端；实现位于 scenario.js。 */
export class ScenarioMessageClient {
  constructor(options?: ScenarioMessageClientOptions);
  /** 可独立调用或覆写的纯请求入口，各实例互不影响。 */
  api: ScenarioApi;
  /** 清理 iframe、监听器和等待任务。 */
  destroy(): void;
  /** 创建并登记平台窗口。 */
  createIframe(
    src: string,
    options: {
      type: ScenarioPlatformType;
      title?: string;
      className?: string;
      container?: HTMLElement;
    },
  ): HTMLIFrameElement;
  /** 移除平台窗口并取消对应等待任务。 */
  removeIframe(element: HTMLIFrameElement): void;
  /** 仅汇总接受握手的平台数据，无响应者正常跳过。 */
  collectData(
    purpose: ScenarioCollectPurpose,
    options?: {
      handshakeTimeout?: number;
      receiptTimeout?: number;
    },
  ): Promise<ScenarioCollectedData[]>;
  /** 收集暂存数据后调用 api.saveAnnotationDraft。 */
  saveAnnotationDraft(): Promise<ScenarioPersistenceResult>;
  /** 收集并校验标注数据后调用 api.submitAnnotations。 */
  submitAnnotations(): Promise<ScenarioPersistenceResult>;
  /** 收集并校验质检数据后调用 api.submitQuality。 */
  submitQuality(): Promise<ScenarioPersistenceResult>;
  /** 更新场景上下文并广播。 */
  setContext(context: Partial<ScenarioContext>): void;
  /** 更新主题并广播。 */
  setTheme(theme: ScenarioContext["theme"]): void;
  /** 更新语言并广播。 */
  setLocale(locale: ScenarioContext["locale"]): void;
  /** 广播场景标注快照。 */
  syncAnnotations(payload: unknown): void;
  /** 发送业务消息，可定向到平台。 */
  post(
    type: string,
    payload?: unknown,
    options?: PlatformMessagePostOptions,
  ): Promise<unknown> | undefined;
  /** 发送带握手和回执的请求。 */
  request(
    type: string,
    payload?: unknown,
    options?: PlatformMessagePostOptions,
  ): Promise<unknown>;
  /** 分发浏览器消息。 */
  handleMessage(event: MessageEvent<unknown>): void;
  /** 向指定平台窗口发送当前上下文。 */
  sendContext(
    recipients: Array<{
      element: HTMLIFrameElement;
      type: ScenarioPlatformType;
    }>,
  ): void;
  /** 筛选平台窗口。 */
  getRecipients(
    target: ScenarioMessageEndpoint,
    excludedElement?: HTMLIFrameElement,
  ): Array<{ element: HTMLIFrameElement; type: ScenarioPlatformType }>;
}
