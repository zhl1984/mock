import type {
  ScenarioAnnotation,
  ScenarioCollectMode,
  ScenarioContext,
  ScenarioMessage,
  ScenarioMessageEndpoint,
  ScenarioPlatformType,
} from "../type";

/** 平台消息发送时可覆盖的协议选项。 */
export interface PlatformMessagePostOptions {
  target?: ScenarioMessageEndpoint;
  receiptId?: string;
  timeout?: number;
}

/** 平台消息客户端的初始化参数。 */
export interface PlatformMessageClientOptions {
  type: ScenarioPlatformType;
  targetWindow?: Window;
  targetOrigin?: string;
  onAnnotationAdd?: (annotation: ScenarioAnnotation) => void;
  onAnnotationsSync?: (payload: { annotations: ScenarioAnnotation[] }) => void;
  onCollectRequest?: (request: { mode: ScenarioCollectMode }) => void;
  onContextChange?: (context: ScenarioContext) => void;
  onMessage?: (message: ScenarioMessage<string>) => void;
}

/**
 * 平台 iframe 消息客户端。
 *
 * 实现保留在 platform.js，此声明为 TypeScript 布局组件提供通信边界类型。
 */
export class PlatformMessageClient {
  constructor(options: PlatformMessageClientOptions);

  /** 初始化顶级场景窗口消息监听。 */
  init(): void;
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
  /** 将收集协议归一化为保存或提交模式。 */
  getCollectRequest(
    message: ScenarioMessage<string>,
  ): { mode: ScenarioCollectMode } | undefined;
  /** 校验并处理浏览器消息事件。 */
  handleMessage(event: MessageEvent<unknown>): void;
}
