import { logPostMessage } from "../utils";
import { BaseMessageClient } from "./base";

const CHANNEL = "scenario-annotation";
const VERSION = "1.0";

/** 平台 iframe 消息客户端；所有平台间通信均经顶级场景窗口中继。 */
export class PlatformMessageClient extends BaseMessageClient {
  constructor(options = {}) {
    super();
    this.type = options.type;
    this.targetWindow = options.targetWindow || window.parent;
    this.targetOrigin = options.targetOrigin || window.location.origin;
    this.onAnnotationAdd = options.onAnnotationAdd;
    this.onAnnotationsSync = options.onAnnotationsSync;
    this.onCollectRequest = options.onCollectRequest;
    this.onContextChange = options.onContextChange;
    this.onMessage = options.onMessage;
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
    };
    logPostMessage(this.type, this.targetOrigin, message, message.target);
    this.targetWindow.postMessage(message, this.targetOrigin);
    return pending;
  }

  /** 将场景收集协议标准化为布局可直接处理的保存或提交模式。 */
  getCollectRequest(message) {
    if (message.type === "COLLECT_SAVE_DATA") return { mode: "save" };
    if (message.type === "COLLECT_SUBMIT_DATA") return { mode: "submit" };
    // 保留旧协议入口，避免场景和平台灰度升级时丢失收集请求。
    if (
      message.type === "COLLECT_REQUEST" &&
      (message.payload?.mode === "save" || message.payload?.mode === "submit")
    ) {
      return { mode: message.payload.mode };
    }
    return undefined;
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
      this.resolveReceipt(message.receiptId, message.payload)
    ) {
      return;
    }
    if (message.type === "ANNOTATION_ADD")
      this.onAnnotationAdd?.(message.payload);
    if (message.type === "ANNOTATIONS_SYNC")
      this.onAnnotationsSync?.(message.payload);
    const collectRequest = this.getCollectRequest(message);
    if (collectRequest) this.onCollectRequest?.(collectRequest);
    if (message.type === "SCENARIO_CONTEXT")
      this.onContextChange?.(message.payload);
    this.onMessage?.(message);
  }
}
