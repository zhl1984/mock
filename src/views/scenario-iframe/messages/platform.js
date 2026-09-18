import {
  MessageReceiptManager,
  createMessageReceiptId,
  logPostMessage,
} from "../utils";

const CHANNEL = "scenario-annotation";
const VERSION = "1.0";

/** 平台 iframe 消息客户端；所有平台间通信均经顶级场景窗口中继。 */
export class PlatformMessageClient {
  constructor(options = {}) {
    this.type = options.type;
    this.targetWindow = options.targetWindow || window.parent;
    this.targetOrigin = options.targetOrigin || window.location.origin;
    this.onAnnotationAdd = options.onAnnotationAdd;
    this.onAnnotationsSync = options.onAnnotationsSync;
    this.onCollectRequest = options.onCollectRequest;
    this.onContextChange = options.onContextChange;
    this.onMessage = options.onMessage;
    this.handleMessage = this.handleMessage.bind(this);
    this.initialized = false;
    this.receipts = new MessageReceiptManager();
  }

  /** 初始化来自顶级场景窗口的消息监听。 */
  init() {
    if (this.initialized) return;
    window.addEventListener("message", this.handleMessage);
    this.initialized = true;
  }

  /** 清理监听和未完成的异步消息。 */
  destroy() {
    if (this.initialized) {
      window.removeEventListener("message", this.handleMessage);
      this.initialized = false;
    }
    this.receipts.destroy();
  }

  /** 通知场景删除指定标注。 */
  removeAnnotation(annotationId) {
    this.post("ANNOTATION_REMOVE", { annotationId }, { target: "scenario" });
  }

  /** 通知场景激活指定标注。 */
  activateAnnotation(annotationId) {
    this.post("ANNOTATION_ACTIVATE", { annotationId }, { target: "scenario" });
  }

  /** 向其他指定类型的平台 iframe 发送消息，场景窗口负责中继。 */
  postToPlatform(target, type, payload, options = {}) {
    return this.post(type, payload, { ...options, target });
  }

  /** 向场景发送需要回执的消息。 */
  request(type, payload, options = {}) {
    const receiptId = createMessageReceiptId(type);
    return this.post(type, payload, { ...options, receiptId });
  }

  /** 向顶级场景窗口发送统一协议消息。 */
  post(type, payload, options = {}) {
    if (!this.type) throw new Error("Platform message type is not configured");
    const pending = options.receiptId
      ? this.receipts.wait(options.receiptId, 1, options.timeout)
      : undefined;
    const message = {
      channel: CHANNEL,
      protocolVersion: VERSION,
      source: this.type,
      target: options.target || "scenario",
      type,
      payload,
      receiptId: options.receiptId,
    };
    logPostMessage(this.type, this.targetOrigin, message, message.target);
    this.targetWindow.postMessage(message, this.targetOrigin);
    return pending;
  }

  /** 只处理来自顶级场景窗口且业务目标匹配当前平台类型的消息。 */
  handleMessage(event) {
    const message = event.data;
    if (
      event.source !== this.targetWindow ||
      event.origin !== this.targetOrigin ||
      message?.channel !== CHANNEL ||
      message?.protocolVersion !== VERSION ||
      (message.target !== "platform" && message.target !== this.type)
    ) {
      return;
    }
    if (
      message.receiptId &&
      this.receipts.resolve(message.receiptId, message.payload)
    ) {
      return;
    }
    if (message.type === "ANNOTATION_ADD")
      this.onAnnotationAdd?.(message.payload);
    if (message.type === "ANNOTATIONS_SYNC")
      this.onAnnotationsSync?.(message.payload);
    if (message.type === "COLLECT_REQUEST")
      this.onCollectRequest?.(message.payload);
    if (message.type === "SCENARIO_CONTEXT")
      this.onContextChange?.(message.payload);
    this.onMessage?.(message);
  }
}
