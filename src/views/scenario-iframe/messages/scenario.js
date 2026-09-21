import { logPostMessage } from "../utils";
import { BaseMessageClient } from "./base";

const CHANNEL = "scenario-annotation";
const VERSION = "1.0";
const PLATFORM_TYPES = new Set([
  "label",
  "object",
  "property",
  "qc",
  "qc-history",
]);

/** 场景工作台消息客户端，负责平台 iframe 注册、广播和平台间中继。 */
export class ScenarioMessageClient extends BaseMessageClient {
  constructor(options = {}) {
    super();
    this.iframes = new Map();
    this.onRemove = options.onAnnotationsRemove;
    this.onActivate = options.onAnnotationActive;
    this.context = { theme: "light", locale: "zh-CN", ...options.context };
  }

  /** 销毁场景创建的 iframe、监听器和未完成的消息回执。 */
  destroy() {
    super.destroy();
    this.iframes.forEach(({ element }) => element.remove());
    this.iframes.clear();
  }

  /** 创建并登记平台 iframe，同时标记平台类型并下发当前上下文。 */
  createIframe(src, options = {}) {
    if (!PLATFORM_TYPES.has(options.type)) {
      throw new Error(`Unsupported platform iframe type: ${options.type}`);
    }
    const element = document.createElement("iframe");
    const url = new URL(src, window.location.href);
    element.src = url.toString();
    element.dataset.scenarioPlatform = "true";
    element.dataset.scenarioPlatformType = options.type;
    element.setAttribute("title", options.title || options.type);
    if (options.className) element.className = options.className;
    (options.container || document.body).appendChild(element);
    this.iframes.set(element, { element, type: options.type });
    this.sendContext([{ element, type: options.type }]);
    return element;
  }

  /** 移除已登记的平台 iframe。 */
  removeIframe(element) {
    this.iframes.delete(element);
    element.remove();
  }

  /** 广播新增加的场景标注。 */
  addAnnotation(annotation) {
    this.post("ANNOTATION_ADD", annotation);
  }

  /** 广播完整场景标注快照。 */
  syncAnnotations(annotations) {
    this.post("ANNOTATIONS_SYNC", { annotations });
  }

  /** 广播标签面板统一状态快照。 */
  syncLabelPanelState(state) {
    this.post("LABEL_PANEL_STATE_SYNC", state);
  }

  /** 更新并广播场景主题和语言上下文。 */
  setContext(context) {
    this.context = { ...this.context, ...context };
    this.sendContext(this.getRecipients("platform"));
  }

  /** 更新并广播场景主题。 */
  setTheme(theme) {
    this.setContext({ theme });
  }

  /** 更新并广播场景语言。 */
  setLocale(locale) {
    this.setContext({ locale });
  }

  /** 向顶级场景窗口发送消息，支持广播或定向平台。 */
  post(type, payload, options = {}) {
    const target = options.target || "platform";
    const recipients = this.getRecipients(target);
    if (options.receiptId && recipients.length === 0) {
      return Promise.reject(
        new Error(`No platform iframe matches target: ${target}`),
      );
    }
    const pending = this.createPendingReceipt(options, recipients.length);
    const message = {
      channel: CHANNEL,
      protocolVersion: VERSION,
      source: "scenario",
      target,
      type,
      payload,
      receiptId: options.receiptId,
    };
    this.sendToRecipients(message, recipients);
    return pending;
  }

  /** 处理中继平台消息，或处理平台发往场景的删除/激活通知。 */
  handleMessage(event) {
    const sender = this.findPlatformSource(event);
    const message = event.data;
    if (
      !sender ||
      message?.channel !== CHANNEL ||
      message?.protocolVersion !== VERSION ||
      message.source !== sender.type
    ) {
      return;
    }
    if (message.target !== "scenario") {
      this.sendToRecipients(
        message,
        this.getRecipients(message.target, sender.element),
      );
      return;
    }
    if (
      message.receiptId &&
      this.resolveReceipt(message.receiptId, message.payload)
    ) {
      return;
    }
    if (message.type === "ANNOTATION_REMOVE") {
      this.onRemove?.(message.payload?.annotationIds);
    }
    if (message.type === "ANNOTATION_ACTIVATE") {
      this.onActivate?.(message.payload?.annotationId);
    }
  }

  /** 按消息目标筛选平台 iframe，并排除中继发送者。 */
  getRecipients(target, excludedElement) {
    return Array.from(this.iframes.values()).filter(
      ({ element, type }) =>
        element !== excludedElement &&
        (target === "platform" || type === target),
    );
  }

  /** 向筛选后的平台 iframe 发送同一条协议消息。 */
  sendToRecipients(message, recipients) {
    recipients.forEach(({ element, type }) => {
      logPostMessage("scenario", window.location.origin, message, type);
      element.contentWindow?.postMessage(message, window.location.origin);
    });
  }

  /** 向平台 iframe 下发当前上下文。 */
  sendContext(recipients) {
    this.sendToRecipients(
      {
        channel: CHANNEL,
        protocolVersion: VERSION,
        source: "scenario",
        target: "platform",
        type: "SCENARIO_CONTEXT",
        payload: { ...this.context },
      },
      recipients,
    );
  }

  /** 查找并校验已登记的平台消息来源。 */
  findPlatformSource(event) {
    for (const iframe of this.iframes.values()) {
      if (event.source === iframe.element.contentWindow) return iframe;
    }
    return undefined;
  }
}
