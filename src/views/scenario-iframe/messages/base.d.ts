import type { PlatformMessagePostOptions } from "./platform";

/** 公共握手与回执生命周期；窗口选择和业务投递由子类实现。 */
export class BaseMessageClient {
  constructor();
  /** 清理监听与等待任务。 */
  destroy(): void;
  /** 统一分发协议消息。 */
  handleMessage(event: MessageEvent<unknown>): void;
  /** 子类覆写业务消息处理。 */
  onMessage(message: unknown, event: MessageEvent<unknown>): void;
  /** 为子类投递生成握手及回执标识。 */
  request(
    type: string,
    payload?: unknown,
    options?: PlatformMessagePostOptions,
  ): Promise<unknown>;
  /** 建立回执等待，未要求回执时不创建任务。 */
  createPendingReceipt(
    options?: PlatformMessagePostOptions,
    expected?: number,
  ): Promise<unknown> | undefined;
  /** 消费握手答复并启动业务超时。 */
  resolveHandshake(
    handshakeId: string,
    receiptId: string,
    accepted: boolean,
    reason?: string,
  ): boolean;
  /** 消费匹配的业务回执。 */
  resolveReceipt(receiptId: string, payload: unknown): boolean;
}
