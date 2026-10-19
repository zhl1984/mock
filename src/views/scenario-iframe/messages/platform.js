import { logPostMessage, parseScenarioParams } from "../utils";
import { BaseMessageClient } from "./base";

const CHANNEL = "scenario-annotation";
const VERSION = "1.0";

/** 平台 iframe 消息客户端；所有平台间通信均经顶级场景窗口中继。 */
export class PlatformMessageClient extends BaseMessageClient {
  constructor(options = {}) {
    super();
    this.type = options.type;
    this.params = parseScenarioParams(window.location.href, options.params);
    this.targetWindow = options.targetWindow || window.parent;
    this.targetOrigin = options.targetOrigin || window.location.origin;
    this.onAnnotationsSync = options.onAnnotationsSync;
    this.onContextChange = options.onContextChange;
    this.onMessageCallback = options.onMessage;
    this.collectHandlers = options.collectHandlers ?? {};
    this.log = options.log ?? true;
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

  /** 向顶级场景窗口发送统一协议消息。 */
  post(type, payload, options = {}) {
    if (!this.type) throw new Error("Platform message type is not configured");
    const pending = this.createPendingReceipt(options);
    const message = {
      channel: CHANNEL,
      protocolVersion: VERSION,
      source: this.type,
      target: options.target || "scenario",
      type,
      payload,
      receiptId: options.receiptId,
      handshakeId: options.handshakeId,
    };
    if (this.log) logPostMessage(this.type, message);
    this.targetWindow.postMessage(message, this.targetOrigin);
    return pending;
  }

  /** 提供平台端握手回复的目标窗口和业务身份。 */
  getHandshakeOptions(message) {
    return {
      source: this.type,
      target: message.source,
      targetWindow:
        message.target === "platform" || message.target === this.type
          ? this.targetWindow
          : undefined,
      targetOrigin: this.targetOrigin,
    };
  }

  /** 业务平台按用途声明是否参与收集，不提供默认数据或通用校验。 */
  getCollectHandler(purpose) {
    return Object.hasOwn(this.collectHandlers, purpose)
      ? this.collectHandlers[purpose]
      : undefined;
  }

  /** 校验并分发平台业务消息。 */
  onMessage(message, event) {
    if (
      event.source !== this.targetWindow ||
      event.origin !== this.targetOrigin ||
      !message ||
      (message.target !== "platform" && message.target !== this.type)
    ) {
      return;
    }
    if (message.type === "ANNOTATIONS_SYNC")
      this.onAnnotationsSync?.(message.payload);
    if (message.type === "SCENARIO_CONTEXT")
      this.onContextChange?.(message.payload);
    this.onMessageCallback?.(message);
  }
}
