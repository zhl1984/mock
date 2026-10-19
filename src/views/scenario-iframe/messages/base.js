import { MessageReceiptManager, createMessageReceiptId } from "../utils";

const CHANNEL = "scenario-annotation";
const VERSION = "1.0";

/**
 * 场景和平台消息客户端的公共基类。
 *
 * 子类负责目标窗口、安全校验和实际发送；基类统一管理监听生命周期与异步回执。
 */
export class BaseMessageClient {
  /** 构造时立即注册监听，浏览器消息在当前同步构造过程结束后才会分发。 */
  constructor() {
    this.receipts = new MessageReceiptManager();
    this.handshakes = new Map();
    // 按 iframe 分开跟踪收集请求，允许同类型多个窗口并存。
    this.peerRequests = new Map();
    this.handleMessage = this.handleMessage.bind(this);
    window.addEventListener("message", this.handleMessage);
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
        payload: { accepted: options.accepted ?? true },
      },
      options.targetOrigin,
    );
  }

  /** 处理未被基类消费的业务消息。 */
  onMessage() {}

  /** 未注册业务处理器的客户端不参与数据收集。 */
  getCollectHandler() {}

  /** 向单一窗口发起可跳过未参与者的收集请求。 */
  requestPeer(purpose, peer, options = {}) {
    const receiptId = createMessageReceiptId("COLLECT_DATA");
    const handshakeId = createMessageReceiptId("handshake");
    return new Promise((resolve, reject) => {
      const pending = {
        peer,
        handshakeId,
        resolve,
        reject,
        accepted: false,
        batch: options.batch,
        receiptTimeout: options.receiptTimeout ?? 300000,
        timer: setTimeout(() => {
          this.peerRequests.delete(receiptId);
          resolve(undefined);
        }, options.handshakeTimeout ?? 200),
      };
      // 先登记再发送，避免即时回执早于等待项建立。
      this.peerRequests.set(receiptId, pending);
      try {
        peer.targetWindow.postMessage(
          {
            channel: CHANNEL,
            protocolVersion: VERSION,
            source: "scenario",
            target: peer.type,
            type: "COLLECT_DATA",
            receiptId,
            handshakeId,
            payload: { purpose },
          },
          peer.targetOrigin,
        );
      } catch (error) {
        clearTimeout(pending.timer);
        this.peerRequests.delete(receiptId);
        reject(error);
      }
    });
  }

  /** 消费单窗口握手或最终回执；校验窗口，避免其他面板代答。 */
  consumePeerResponse(message, event) {
    const pending = this.peerRequests.get(message.receiptId);
    if (
      !pending ||
      event.source !== pending.peer.targetWindow ||
      event.origin !== pending.peer.targetOrigin ||
      message.source !== pending.peer.type ||
      message.handshakeId !== pending.handshakeId
    )
      return false;
    if (message.type === "RECEIPT_HANDSHAKE") {
      if (pending.accepted) return true;
      clearTimeout(pending.timer);
      if (message.payload?.accepted !== true) {
        this.peerRequests.delete(message.receiptId);
        pending.resolve(undefined);
        return true;
      }
      pending.accepted = true;
      pending.timer = setTimeout(() => {
        this.peerRequests.delete(message.receiptId);
        pending.reject(new Error("Message receipt timeout"));
      }, pending.receiptTimeout);
      return true;
    }
    if (message.type !== "RECEIPT_RESULT" || !pending.accepted) return true;
    clearTimeout(pending.timer);
    this.peerRequests.delete(message.receiptId);
    const result = message.payload;
    if (!result || result.valid !== true || !("data" in result)) {
      pending.reject(
        new Error(
          result?.errors?.[0]?.message || "Collection validation failed",
        ),
      );
    } else pending.resolve(result);
    return true;
  }

  /** 业务处理器存在才确认参与；异常转换为失败回执，不伪造成功。 */
  handleCollectRequest(message, event) {
    const options = this.getHandshakeOptions(message, event);
    if (
      !options?.targetWindow ||
      event.source !== options.targetWindow ||
      event.origin !== options.targetOrigin
    )
      return;
    const handler = this.getCollectHandler(message.payload?.purpose);
    this.sendHandshake(message, {
      ...options,
      accepted: typeof handler === "function",
    });
    if (typeof handler !== "function") return;
    const reply = (payload) =>
      options.targetWindow.postMessage(
        {
          channel: CHANNEL,
          protocolVersion: VERSION,
          source: options.source,
          target: options.target,
          type: "RECEIPT_RESULT",
          receiptId: message.receiptId,
          handshakeId: message.handshakeId,
          payload,
        },
        options.targetOrigin,
      );
    // 握手先于异步校验及数据读取，不等待业务完成才确认参与。
    Promise.resolve()
      .then(() => handler(message.payload))
      .then(reply, (error) =>
        reply({
          valid: false,
          errors: [
            {
              message:
                error instanceof Error ? error.message : "Collection failed",
            },
          ],
        }),
      )
      .catch((error) => {
        // 对端已导航或回执不可克隆时无法送达，发送端由业务超时结束等待。
        if (this.log)
          console.error("Collection response could not be sent", error);
      });
  }

  /** 统一处理握手和回执，再把业务消息交给子类。 */
  handleMessage(event) {
    const message = event.data;
    if (message?.channel !== CHANNEL || message?.protocolVersion !== VERSION) {
      return;
    }
    if (this.consumePeerResponse(message, event)) return;
    if (
      message.type === "COLLECT_DATA" &&
      message.handshakeId &&
      message.receiptId
    ) {
      this.handleCollectRequest(message, event);
      return;
    }
    // 明确的迟到结果不再进入业务回调。
    if (message.type === "RECEIPT_RESULT") return;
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

  /** 清理浏览器监听和全部未完成的异步回执。 */
  destroy() {
    window.removeEventListener("message", this.handleMessage);
    this.receipts.destroy();
    this.handshakes.forEach(({ reject, timer }) => {
      clearTimeout(timer);
      reject(new Error("Message receipt manager destroyed"));
    });
    this.handshakes.clear();
    this.cancelPeerRequests();
  }

  /** 移除窗口或销毁客户端时结束对应的收集等待。 */
  cancelPeerRequests(targetWindow, batch) {
    this.peerRequests.forEach((pending, id) => {
      if (targetWindow && pending.peer.targetWindow !== targetWindow) return;
      if (batch && pending.batch !== batch) return;
      clearTimeout(pending.timer);
      this.peerRequests.delete(id);
      pending.reject(
        new Error("Collection target removed or client destroyed"),
      );
    });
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
