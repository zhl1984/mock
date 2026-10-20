import { logPostMessage, parseScenarioParams } from "../utils";
import { BaseMessageClient } from "./base";
import {
  saveScenarioAnnotationDraftApi,
  submitScenarioAnnotationsApi,
  submitScenarioQualityDataApi,
  approveScenarioQualityApi,
  rejectScenarioQualityApi,
} from "../api";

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
    // 保留外部业务扩展回调，避免覆盖基类的 onMessage 分发钩子。
    this.onMessageCallback = options.onMessage;
    this.params = parseScenarioParams(window.location.href, options.params);
    this.context = {
      theme: "light",
      locale: "zh-CN",
      ...options.context,
    };
    this.log = options.log ?? true;
    // 每个实例保留独立入口，调用方可封装请求而不影响其他客户端。
    this.api = {
      saveAnnotationDraft: saveScenarioAnnotationDraftApi,
      submitAnnotations: submitScenarioAnnotationsApi,
      submitQuality: submitScenarioQualityDataApi,
      approveQuality: approveScenarioQualityApi,
      rejectQuality: rejectScenarioQualityApi,
    };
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
    this.cancelPeerRequests(element.contentWindow);
    this.iframes.delete(element);
    element.remove();
  }

  /** 收集模板已格式化的暂存数据，再原样交给纯 API 入口。 */
  async saveAnnotationDraft(overrides = {}) {
    const data = await this.collectData("annotation-draft");
    return this.api.saveAnnotationDraft({
      taskId: this.params.taskId,
      itemId: this.params.itemId,
      mode: this.params.mode,
      data,
      ...overrides,
    });
  }

  /** 收集并等待平台标注校验成功后提交；失败时不会调用 API。 */
  async submitAnnotations(overrides = {}) {
    const data = await this.collectData("annotation-submit");
    // 只有明确的业务失败才阻止提交；通用通信层不要求返回 valid。
    const invalid = data.find((result) => result.valid === false);
    if (invalid)
      throw new Error(
        invalid.errors?.[0]?.message || "Collection validation failed",
      );
    return this.api.submitAnnotations({
      taskId: this.params.taskId,
      itemId: this.params.itemId,
      mode: this.params.mode,
      data,
      ...overrides,
    });
  }

  /** 收集并等待平台质检校验成功后提交；失败时不会调用 API。 */
  async submitQuality(overrides = {}) {
    const data = await this.collectData("quality-submit");
    // 质检意见提交沿用自身业务校验，不影响自定义用途的原始回执。
    const invalid = data.find((result) => result.valid === false);
    if (invalid)
      throw new Error(
        invalid.errors?.[0]?.message || "Collection validation failed",
      );
    return this.api.submitQuality({
      taskId: this.params.taskId,
      itemId: this.params.itemId,
      mode: this.params.mode,
      data,
      ...overrides,
    });
  }

  /** 确认质检通过；意见提交由调用方单独完成，不隐式收集。 */
  async approveQuality(data = {}) {
    return this.api.approveQuality({
      taskId: this.params.taskId,
      itemId: this.params.itemId,
      mode: this.params.mode,
      ...data,
    });
  }

  /** 确认质检驳回；意见提交由调用方单独完成，不隐式收集。 */
  async rejectQuality(data = {}) {
    return this.api.rejectQuality({
      taskId: this.params.taskId,
      itemId: this.params.itemId,
      mode: this.params.mode,
      ...data,
    });
  }

  /** 按调用方自定义用途收集，仅汇总握手接受者，每项代表一个独立 iframe。 */
  async collectData(purpose, options = {}) {
    const peers = this.getRecipients("platform");
    const batch = Symbol("collection");
    try {
      const results = await Promise.all(
        peers.map(async ({ element, type }, index) => {
          const response = await this.requestPeer(
            purpose,
            {
              type,
              targetWindow: element.contentWindow,
              targetOrigin: window.location.origin,
            },
            { ...options, batch },
          );
          if (response === undefined) return undefined;
          // 保留业务状态及自定义字段；false、0、空字符串也属于有效回执值。
          const result =
            response !== null &&
            typeof response === "object" &&
            !Array.isArray(response)
              ? response
              : { data: response };
          return { ...result, iframeId: index, platformType: type };
        }),
      );
      if (this.log) console.log("[Scenario] collectData", { purpose, results });
      return results.filter((item) => item !== undefined);
    } catch (error) {
      // 一处失败后结束本批等待，其他并发收集批次不受影响。
      this.cancelPeerRequests(undefined, batch);
      throw error;
    }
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
      handshakeId: options.handshakeId,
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

  /** 校验并处理场景业务消息，内置处理后通知外部回调；中继消息只转发。 */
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
      // 保留首参供既有定位逻辑使用，附加 payload 支持质检历史的 qcId。
      this.onActivate?.(message.payload?.annotationId, message.payload);
    }
    this.onMessageCallback?.(message);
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
