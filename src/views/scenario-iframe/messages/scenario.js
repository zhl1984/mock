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
    /** @type {import("../type").ScenarioPlatformStates} 未收到消息的平台不创建状态项。 */
    this.state = {};
    this.context = {
      theme: "light",
      locale: "zh-CN",
      ...options.context,
    };
    this.log = options.log ?? true;
  }

  /** 销毁场景创建的 iframe、监听器和未完成的消息回执。 */
  destroy() {
    super.destroy();
    this.iframes.forEach(({ element }) => element.remove());
    this.iframes.clear();
  }

  /** 创建并登记平台 iframe，使用 URL 补齐初始上下文，不依赖消息就绪时机。 */
  createIframe(src, options = {}) {
    if (!PLATFORM_TYPES.has(options.type)) {
      throw new Error(`Unsupported platform iframe type: ${options.type}`);
    }
    const element = document.createElement("iframe");
    const url = new URL(src, window.location.href);
    // 显式 URL 参数优先；仅补齐缺失项，后续上下文变化仍走 setContext。
    if (!url.searchParams.has("theme"))
      url.searchParams.set("theme", this.context.theme);
    if (!url.searchParams.has("locale"))
      url.searchParams.set("locale", this.context.locale);
    element.src = url.toString();
    element.dataset.scenarioPlatform = "true";
    element.dataset.scenarioPlatformType = options.type;
    element.setAttribute("title", options.title || options.type);
    if (options.className) element.className = options.className;
    (options.container || document.body).appendChild(element);
    this.iframes.set(element, { element, type: options.type });
    return element;
  }

  /** 移除已登记的平台 iframe。 */
  removeIframe(element) {
    this.iframes.delete(element);
    element.remove();
  }

  /** 暂存格式化快照；接口统一后在此接入，当前不持久化或伪造成功。
   * @param {Record<string, unknown>} snapshot 场景组织的完整提交数据。
   * @returns {Promise<{success: boolean, message: string}>} 暂存结果。
   */
  async saveDraft(snapshot) {
    return this.persistSnapshot("draft", snapshot);
  }

  /** 保存格式化快照，返回统一结果供场景提示。
   * @param {Record<string, unknown>} snapshot 场景组织的完整提交数据。
   * @returns {Promise<{success: boolean, message: string}>} 保存结果。
   */
  async save(snapshot) {
    return this.persistSnapshot("save", snapshot);
  }

  /** 预留统一接口接入点；未接入时只返回失败，不发送未知接口请求。
   * @param {"draft" | "save"} mode 持久化动作。
   * @param {Record<string, unknown>} snapshot 格式化业务快照。
   */
  async persistSnapshot(mode, snapshot) {
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
      return { success: false, message: "快照数据格式无效" };
    }
    return {
      success: false,
      message: mode === "draft" ? "暂存接口尚未接入" : "保存接口尚未接入",
    };
  }

  /** 广播标注变更动作及完整场景标注快照。 */
  syncAnnotations(payload) {
    this.post("ANNOTATIONS_SYNC", payload);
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

  /** 提供场景端握手回复的目标窗口和业务身份。 */
  getHandshakeOptions(message, event) {
    const sender = this.findPlatformSource(event);
    return {
      source: "scenario",
      target: message.source,
      targetWindow: sender?.element.contentWindow,
      targetOrigin: window.location.origin,
    };
  }

  /** 处理中继平台消息，或处理平台发往场景的删除、激活及状态通知。 */
  onMessage(message, event) {
    const sender = this.findPlatformSource(event);
    if (!sender || message.source !== sender.type) return;
    if (message.target !== "scenario") {
      this.sendToRecipients(
        message,
        this.getRecipients(message.target, sender.element),
      );
      return;
    }
    if (message.type === "ANNOTATION_REMOVE") {
      this.onRemove?.(message.payload?.annotationIds);
    }
    if (message.type === "ANNOTATION_ACTIVATE") {
      this.onActivate?.(message.payload?.annotationId);
    }
    if (message.type === "PLATFORM_STATE_SYNC") {
      const state = message.payload;
      if (
        !state ||
        typeof state !== "object" ||
        typeof state.status !== "boolean" ||
        typeof state.errorMessage !== "string" ||
        !("data" in state)
      ) {
        return;
      }
      // 使用已登记并校验过的业务类型，同类型更新不覆盖其他面板状态。
      this.state[sender.type] = state;
      // 仅缓存状态，供保存和提交读取；不回发平台，避免状态同步形成循环。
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
    recipients.forEach(({ element }) => {
      if (this.log) logPostMessage("scenario", message);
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
    // 当前客户端固定同源发送，接收也必须验证 origin，避免 iframe 导航后伪造状态。
    if (event.origin !== window.location.origin) return undefined;
    for (const iframe of this.iframes.values()) {
      if (event.source === iframe.element.contentWindow) return iframe;
    }
    return undefined;
  }
}
