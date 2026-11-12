import type {
  ScenarioContext,
  ScenarioMessage,
  ScenarioMessageEndpoint,
  ScenarioPlatformType,
  ScenarioCollectPurpose,
  ScenarioCollectHandler,
} from "../type";
import type { ScenarioTaskParams } from "../utils";
import type { MessageOptions, MessageHandle } from "./message";

/** 平台消息发送时可覆盖的协议选项。 */
export interface PlatformMessagePostOptions {
  target?: ScenarioMessageEndpoint;
  receiptId?: string;
  timeout?: number;
  handshakeId?: string;
  handshakeTimeout?: number;
  receiptTimeout?: number;
}

/** 平台消息客户端的初始化参数。 */
export interface PlatformMessageClientOptions {
  params?: ScenarioTaskParams;
  type: ScenarioPlatformType;
  targetWindow?: Window;
  targetOrigin?: string;
  log?: boolean;
  onContextChange?: (context: ScenarioContext) => void;
  onMessage?: (message: ScenarioMessage<string>) => void;
  collectHandlers?: Partial<
    Record<ScenarioCollectPurpose, ScenarioCollectHandler>
  >;
}

/**
 * 平台 iframe 消息客户端。
 *
 * 实现保留在 platform.js，此声明为 TypeScript 布局组件提供通信边界类型。
 */
export class PlatformMessageClient {
  /** Open a native scene overlay. */
  openMessage(options: MessageOptions): MessageHandle;
  constructor(options: PlatformMessageClientOptions);
  /** 从 URL 初始化的任务上下文，显式配置优先。 */
  params: ScenarioTaskParams;
  /** 清理消息监听和未完成回执。 */
  destroy(): void;
  /** 通知顶级场景删除指定标注。 */
  removeAnnotation(annotationId: string): void;
  /** 通知顶级场景激活指定标注。 */
  activateAnnotation(annotationId: string): void;
  /** 经顶级场景中继发送到指定平台。 */
  postToPlatform(
    target: ScenarioPlatformType,
    type: string,
    payload?: unknown,
    options?: Omit<PlatformMessagePostOptions, "target">,
  ): Promise<unknown> | undefined;
  /** 发送并等待回执。 */
  request(
    type: string,
    payload?: unknown,
    options?: PlatformMessagePostOptions,
  ): Promise<unknown>;
  /** 发送统一协议消息。 */
  post(
    type: string,
    payload?: unknown,
    options?: PlatformMessagePostOptions,
  ): Promise<unknown> | undefined;
  /** 校验并处理浏览器消息事件。 */
  handleMessage(event: MessageEvent<unknown>): void;
}
