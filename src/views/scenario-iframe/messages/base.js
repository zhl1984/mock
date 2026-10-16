import { MessageReceiptManager, createMessageReceiptId } from "../utils";

const CHANNEL = "scenario-annotation";
const VERSION = "1.0";

/**
 * 场景和平台消息客户端的公共基类。
 *
 * 子类负责目标窗口、安全校验和实际发送；基类统一管理监听生命周期与异步回执。
 */
export class BaseMessageClient {
  constructor() {
    this.initialized = false;
    this.receipts = new MessageReceiptManager();
    this.handshakes = new Map();
    this.handleMessage = this.handleMessage.bind(this);
  }

  /** 发送统一协议握手响应，子类只提供窗口和业务身份差异。 */
  sendHandshake(message, options) {
    options.targetWindow?.postMessage(
      {
        channel: CHANNEL,
        protocolVersion: VERSION,
        source: options.source,
        target: options.target,
        type: "RECEIPT_HANDSHAKE",
        receiptId: message.receiptId,
        handshakeId: message.handshakeId,
        payload: { accepted: true },
      },
      options.targetOrigin,
    );
  }

  /** 处理未被基类消费的业务消息。 */
  onMessage() {}

  /** 统一处理握手和回执，再把业务消息交给子类。 */
  handleMessage(event) {
    const message = event.data;
    if (message?.channel !== CHANNEL || message?.protocolVersion !== VERSION) {
      return;
    }
    if (message.type === "RECEIPT_HANDSHAKE") {
      this.resolveHandshake(
        message.handshakeId,
        message.receiptId,
        message.payload?.accepted === true,
        message.payload?.reason,
      );
      return;
    }
    if (message.handshakeId && message.receiptId) {
      this.sendHandshake(message, this.getHandshakeOptions(message, event));
    }
    if (
      message.receiptId &&
      this.resolveReceipt(message.receiptId, message.payload)
    ) {
      return;
    }
    this.onMessage(message, event);
  }

  /** 启动当前客户端的浏览器消息监听。 */
  init() {
    if (this.initialized) return;
    window.addEventListener("message", this.handleMessage);
    this.initialized = true;
  }

  /** 清理浏览器监听和全部未完成的异步回执。 */
  destroy() {
    if (this.initialized) {
      window.removeEventListener("message", this.handleMessage);
      this.initialized = false;
    }
    this.receipts.destroy();
    this.handshakes.forEach(({ reject, timer }) => {
      clearTimeout(timer);
      reject(new Error("Message receipt manager destroyed"));
    });
    this.handshakes.clear();
  }

  /** 创建带类型前缀的回执请求，并交由子类投递消息。 */
  request(type, payload, options = {}) {
    const handshakeId = `${createMessageReceiptId(type)}-handshake`;
    return this.post(type, payload, {
      ...options,
      receiptId: createMessageReceiptId(type),
      handshakeId,
    });
  }

  /** 为已实际发送的消息创建回执等待任务。 */
  createPendingReceipt(options = {}, expected = 1) {
    if (!options.receiptId) return undefined;
    if (options.handshakeId) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this.handshakes.delete(options.handshakeId);
          reject(new Error("Message receipt handshake timeout"));
        }, options.handshakeTimeout ?? 200);
        this.handshakes.set(options.handshakeId, {
          remaining: expected,
          accepted: 0,
          options,
          resolve,
          reject,
          timer,
        });
      });
    }
    return this.receipts.wait(options.receiptId, expected, options.timeout);
  }

  /** 完成协议握手后，才开始等待业务回执。 */
  resolveHandshake(handshakeId, receiptId, accepted, reason) {
    const pending = this.handshakes.get(handshakeId);
    if (!pending || pending.options.receiptId !== receiptId) return false;
    if (pending.remaining <= 0) return false;
    pending.remaining -= 1;
    if (!accepted) {
      if (pending.remaining <= 0 && pending.accepted === 0) {
        clearTimeout(pending.timer);
        this.handshakes.delete(handshakeId);
        pending.reject(
          new Error(reason || "Message receipt handshake rejected"),
        );
      }
      return true;
    }
    pending.accepted += 1;
    if (pending.remaining > 0) return true;
    clearTimeout(pending.timer);
    this.handshakes.delete(handshakeId);
    pending.resolve(
      this.receipts.wait(
        receiptId,
        pending.accepted,
        pending.options.receiptTimeout ??
          pending.options.timeout ??
          5 * 60 * 1000,
      ),
    );
    return true;
  }

  /** 尝试消费收到的回执，未命中时交由子类继续处理业务消息。 */
  resolveReceipt(receiptId, payload) {
    if (!receiptId) return false;
    return this.receipts.resolve(receiptId, payload);
  }
}
