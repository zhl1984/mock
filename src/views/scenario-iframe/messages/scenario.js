import {
  MessageReceiptManager,
  createMessageReceiptId,
  logPostMessage,
} from "../utils";

const CHANNEL = "scenario-annotation";
const VERSION = "1.0";
const DEFAULT_CONTEXT = { theme: "light", locale: "zh-CN" };
const PLATFORM_TYPES = new Set([
  "label",
  "object",
  "property",
  "qc",
  "qc-history",
]);

/** 场景工作台消息客户端，负责平台 iframe 注册、广播和平台间消息中继。 */
export class ScenarioMessageClient {
  constructor(options = {}) {
    this.iframes = new Map();
    this.onRemove = options.onAnnotationsRemove;
    this.onActivate = options.onAnnotationActive;
    this.handleMessage = this.handleMessage.bind(this);
    this.initialized = false;
    this.receipts = new MessageReceiptManager();
    this.context = { ...DEFAULT_CONTEXT, ...options.context };
  }

  /** 初始化平台消息监听。 */
  init() {
    if (this.initialized) return;
    window.addEventListener("message", this.handleMessage);
    this.initialized = true;
  }

  /** 销毁场景创建的 iframe、监听和未完成的消息回执。 */
  destroy() {
    if (this.initialized) {
      window.removeEventListener("message", this.handleMessage);
      this.initialized = false;
    }
    this.receipts.destroy();
    this.iframes.forEach(({ element }) => element.remove());
    this.iframes.clear();
  }

  /** 创建并登记平台 iframe；type 既标识业务身份，也用于定向转发。 */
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
    // 新创建的 iframe 必须先获得当前主题和语言，避免首次渲染与场景不一致。
    this.sendContext([{ element, type: options.type }]);
    return element;
  }

  /** 移除已登记的平台 iframe，并停止接收其消息。 */
  removeIframe(element) {
    this.iframes.delete(element);
    element.remove();
  }

  /** 获取全部标注信息。 */
  async getAnnotations() {
    // TODO 获取全部标注的接口
    return [];
  }

  /** 将新增标注广播给全部平台 iframe。 */
  addAnnotation(annotation) {
    this.post("ANNOTATION_ADD", annotation);
  }

  /** 将完整标注快照广播给全部平台 iframe。 */
  syncAnnotations(annotations) {
    this.post("ANNOTATIONS_SYNC", { annotations });
  }

  /** 替换并广播场景通用上下文，供所有平台 iframe 同步主题和语言。 */
  setContext(context) {
    this.context = { ...this.context, ...context };
    this.sendContext(this.getRecipients("platform"));
  }

  /** 更新并广播当前场景主题。 */
  setTheme(theme) {
    this.setContext({ theme });
  }

  /** 更新并广播当前场景语言。 */
  setLocale(locale) {
    this.setContext({ locale });
  }

  /** 请求全部平台 iframe 收集保存数据。 */
  handleSaveData() {
    return this.request("COLLECT_SAVE_DATA").then(() => {
      // TODO 保存全部的数据的接口
    });
  }

  /** 请求全部平台 iframe 收集提交数据。 */
  handleSubmitData() {
    return this.request("COLLECT_SUBMIT_DATA").then(() => {
      // TODO 提交全部的数据的接口
    });
  }

  /** 向指定业务端点发送需要回执的消息；默认广播给全部平台。 */
  request(type, payload, options = {}) {
    const receiptId = createMessageReceiptId(type);
    return this.post(type, payload, {
      ...options,
      receiptId,
    });
  }

  /**
   * 从场景向平台发送消息。
   * target 为 platform 时广播；为具体 type 时只发送给对应平台注册 iframe。
   */
  post(type, payload, options = {}) {
    const target = options.target || "platform";
    const recipients = this.getRecipients(target);
    if (options.receiptId && recipients.length === 0) {
      return Promise.reject(
        new Error(`No platform iframe matches target: ${target}`),
      );
    }
    const pending = options.receiptId
      ? this.receipts.wait(
          options.receiptId,
          recipients.length,
          options.timeout,
        )
      : undefined;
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

  /** 处理平台发给场景的消息，或中继到另一个平台 iframe。 */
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
      this.receipts.resolve(message.receiptId, message.payload)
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

  /** 按业务目标筛选平台 iframe；platform 表示广播，排除发送者防止中继回环。 */
  getRecipients(target, excludedElement) {
    return Array.from(this.iframes.values()).filter(
      ({ element, type }) =>
        element !== excludedElement &&
        (target === "platform" || type === target),
    );
  }

  /** 向已筛选的平台 iframe 发送同一条协议消息。 */
  sendToRecipients(message, recipients) {
    recipients.forEach(({ element, type }) => {
      logPostMessage("scenario", message, type);
      element.contentWindow?.postMessage(message);
    });
  }

  /** 将当前场景上下文发送给指定的平台 iframe，不等待业务回执。 */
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

  /** 查找并校验已登记的平台 iframe 消息来源。 */
  findPlatformSource(event) {
    for (const iframe of this.iframes.values()) {
      if (event.source === iframe.element.contentWindow) {
        return iframe;
      }
    }
    return undefined;
  }
}
