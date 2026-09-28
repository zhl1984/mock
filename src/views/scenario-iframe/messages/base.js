import { MessageReceiptManager, createMessageReceiptId } from "../utils";

/**
 * 场景和平台消息客户端的公共基类。
 *
 * 子类负责目标窗口、安全校验和实际发送；基类统一管理监听生命周期与异步回执。
 */
export class BaseMessageClient {
  constructor() {
    this.initialized = false;
    this.receipts = new MessageReceiptManager();
    this.handleMessage = this.handleMessage.bind(this);
  }

  /** 供子类覆盖的浏览器消息入口，基础类本身不处理业务消息。 */
  handleMessage() {}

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
  }

  /** 创建带类型前缀的回执请求，并交由子类投递消息。 */
  request(type, payload, options = {}) {
    return this.post(type, payload, {
      ...options,
      receiptId: createMessageReceiptId(type),
    });
  }

  /** 为已实际发送的消息创建回执等待任务。 */
  createPendingReceipt(options = {}, expected = 1) {
    if (!options.receiptId) return undefined;
    return this.receipts.wait(options.receiptId, expected, options.timeout);
  }

  /** 尝试消费收到的回执，未命中时交由子类继续处理业务消息。 */
  resolveReceipt(receiptId, payload) {
    if (!receiptId) return false;
    return this.receipts.resolve(receiptId, payload);
  }
}
