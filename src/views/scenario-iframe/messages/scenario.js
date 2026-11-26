import { toLogin } from "@/router/toLogin";
import { MessageHost } from "./message";
import { logPostMessage, parseScenarioParams } from "../utils";
import { BaseMessageClient } from "./base";
import { scenarioIframeApi } from "../api";

const CHANNEL = "scenario-annotation";
const VERSION = "1.0";
const MODAL_IFRAME_Z_INDEX = "1000";

/** 聚合各面板负责的结果分区，不适配旧字段，也不补未参与的分区。 */
function mergeAnnotationData(results) {
  const input = {};
  for (const type of ["GLOBAL", "FRAME", "SEGMENT"]) {
    // 显式空数组保留清空语义；没有参与该分区的面板不产生写入。
    const participants = results.filter((result) =>
      Object.hasOwn(result.data ?? {}, type),
    );
    if (!participants.length) continue;
    if (participants.some((result) => !Array.isArray(result.data[type])))
      throw new Error(`Invalid annotation partition: ${type}`);
    input[type] = participants.flatMap((result) => result.data[type]);
  }
  return input;
}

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
    // 暴露完整语义化 API；复制集合以隔离各实例对请求方法的覆写。
    this.api = { ...scenarioIframeApi };
    this.messages = new MessageHost(this);
  }

  /** 销毁场景创建的 iframe、监听器和未完成的消息回执。 */
  destroy() {
    this.messages.destroy();
    super.destroy();
    this.iframes.forEach(({ element }) => element.remove());
    this.iframes.clear();
  }

  /** 创建并登记平台 iframe，使用 URL 补齐初始上下文，不依赖消息就绪时机。 */
  createIframe(src, options = {}) {
    // 自定义身份参与原有路由；拒绝空值与保留广播目标，避免登记后无法寻址。
    if (
      typeof options.type !== "string" ||
      !options.type.trim() ||
      options.type !== options.type.trim() ||
      options.type === "scenario" ||
      options.type === "platform"
    ) {
      throw new Error(`Unsupported platform iframe type: ${options.type}`);
    }
    const element = document.createElement("iframe");
    // 插入 DOM 前隐藏 modal；load 只代表文档加载，不能代表弹窗已完成渲染。
    if (options.type === "modal") {
      element.style.opacity = "0";
      element.style.pointerEvents = "none";
    }
    const url = new URL(src, window.location.href);
    // 面板可显式指定上下文；旧宿主未提供时保留缺省状态。
    for (const key of ["taskMode", "itemMode"]) {
      if (!url.searchParams.has(key) && this.params[key] != null)
        url.searchParams.set(key, String(this.params[key]));
    }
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

  /** 创建覆盖宿主视口的公共弹窗 iframe，并纳入标准消息与销毁流程。 */
  createModalIframe(src, options = {}) {
    const element = this.createIframe(src, {
      ...options,
      type: "modal",
      container: document.body,
    });
    element.dataset.scenarioModal = "true";
    Object.assign(element.style, {
      position: "fixed",
      inset: "0",
      width: "100%",
      height: "100%",
      border: "0",
      background: "transparent",
      colorScheme: "normal",
      zIndex: MODAL_IFRAME_Z_INDEX,
    });
    return element;
  }

  /** 移除已登记的平台 iframe。 */
  removeIframe(element) {
    this.cancelPeerRequests(element.contentWindow);
    this.iframes.delete(element);
    element.remove();
  }

  /** 按 GLOBAL、SEGMENT、FRAME 分区合并后暂存；不校验完成状态。 */
  async saveAnnotations(overrides = {}) {
    try {
      const data = await this.collectData("annotation-draft");
      return await this.api.saveAnnotations(
        overrides.taskId ?? this.params.taskId,
        overrides.itemId ?? this.params.itemId,
        mergeAnnotationData(data),
      );
    } catch (error) {
      // 收集和保存失败均原样抛出，不将失败包装成成功结果。
      if (this.log) console.error("[Scenario] saveAnnotations failed", error);
      throw error;
    }
  }

  /** 单次收集并校验标注，保存成功后提交样本；任一步失败均向外抛出。 */
  async submitAnnotations(overrides = {}) {
    try {
      const data = await this.collectData("annotation-submit");
      // 校验失败时不写入，暂存流程仍允许保存未完成的标注。
      const invalid = data.find((result) => result.status === false);
      if (invalid)
        throw new Error(invalid.message || "Collection validation failed");
      const taskId = overrides.taskId ?? this.params.taskId;
      const itemId = overrides.itemId ?? this.params.itemId;
      // 回执元数据仅供校验和定位，接口只接收合并后的业务帧。
      const input = mergeAnnotationData(data);
      const saved = await this.api.saveAnnotations(taskId, itemId, input);
      // 布尔 false 同样表示保存失败，不能继续推进样本状态。
      if (saved !== true) throw new Error("Save annotations failed");
      return await this.api.submitSample(taskId, itemId);
    } catch (error) {
      // 包含数据格式异常；await 提交请求以确保异步失败也进入此处。
      if (this.log) console.error("[Scenario] submitAnnotations failed", error);
      throw error;
    }
  }

  /** 全部回执校验通过后依次保存问题，成功返回 true；失败停止且不回滚已保存项。 */
  async saveQualityIssue(overrides = {}) {
    try {
      const data = await this.collectData("quality-submit");
      // 先检查全部回执，避免已知校验失败时仍写入部分问题。
      const invalid = data.find((result) => result.status === false);
      if (invalid)
        throw new Error(invalid.message || "Collection validation failed");
      const taskId = overrides.taskId ?? this.params.taskId;
      // 每项 data 是一条接口可用的问题；顺序等待确保失败后不再写入。
      for (const result of data) {
        await this.api.saveQualityIssue(taskId, result.data);
      }
      return true;
    } catch (error) {
      // 包含收集格式异常和请求失败，交由调用方显示失败状态。
      if (this.log) console.error("[Scenario] saveQualityIssue failed", error);
      throw error;
    }
  }

  /** 通过或驳回质检，成功返回 true；不隐式收集或保存意见，失败原样抛出。 */
  async reviewSample(data, overrides = {}) {
    try {
      // 通过或驳回参数沿用接口契约，任务与样本支持单次覆盖。
      await this.api.reviewSample(
        overrides.taskId ?? this.params.taskId,
        overrides.itemId ?? this.params.itemId,
        data,
      );
      return true;
    } catch (error) {
      // 不把审核失败包装为成功，交由调用方显示并决定是否重试。
      if (this.log) console.error("[Scenario] reviewSample failed", error);
      throw error;
    }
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
          // 保留原参与者序号，过滤未参与者后同类型窗口仍可分别识别。
          return { ...response, iframeId: index, platformType: type };
        }),
      );
      // 日志和调用方使用同一份有效结果，不包含未握手成功的空项。
      const collectedResults = results.filter((item) => item !== undefined);
      if (this.log)
        console.log("[Scenario] collectData", {
          purpose,
          results: collectedResults,
        });
      return collectedResults;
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
    this.messages.refresh();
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
    // 登录消息仅由顶层场景消费，不参与平台中继或业务回调。
    if (message.type === "TO_LOGIN") {
      if (message.target === "scenario") void toLogin();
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
      ["MESSAGE_OPEN", "MESSAGE_UPDATE", "MESSAGE_CLOSE"].includes(message.type)
    ) {
      this.messages.receive(message, sender);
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
