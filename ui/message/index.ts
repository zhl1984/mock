import { messageStyles } from "./styles";
import type { MessageAction, MessageConfig, MessageView } from "./types";
export type * from "./types";

const styleKeys = new Set([
  "top",
  "left",
  "right",
  "bottom",
  "width",
  "maxWidth",
  "minWidth",
  "transform",
  "color",
  "backgroundColor",
  "borderRadius",
]);

/** 创建按需使用的原生浮层；调用方负责业务，组件只报告操作。 */
export function openMessage(
  options: MessageConfig & {
    onAction: (action: MessageAction) => void;
    theme?: string;
    locale?: string;
  },
): MessageView {
  const host = document.createElement("div");
  host.dataset.messageHost = "";
  const shadow = host.attachShadow({ mode: "open" });
  const sheet = document.createElement("style");
  sheet.textContent = messageStyles;
  const surface = document.createElement("section");
  surface.className = "surface";
  const card = document.createElement("div");
  card.className = "card";
  // 不接收任意 CSS 文本或资源 URL，定位配置不能修改宿主节点。
  for (const [key, value] of Object.entries(options.style ?? {})) {
    if (
      styleKeys.has(key) &&
      typeof value === "string" &&
      !/url\s*\(|[;{}]/i.test(value)
    )
      (key === "backgroundColor" || key === "borderRadius"
        ? card
        : surface
      ).style.setProperty(
        key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`),
        value,
      );
  }
  card.setAttribute("role", options.kind === "confirm" ? "dialog" : "status");
  const header = document.createElement("div");
  header.className = "header";
  const title = document.createElement("span");
  const icon = document.createElement("span");
  icon.className = "icon";
  icon.textContent = "!";
  icon.setAttribute("aria-hidden", "true");
  header.append(icon, title);
  const body = document.createElement("div");
  body.className = "content";
  const footer = document.createElement("div");
  footer.className = "footer";
  const cancel = document.createElement("button");
  const confirm = document.createElement("button");
  cancel.type = confirm.type = "button";
  cancel.dataset.action = "cancel";
  confirm.dataset.action = "confirm";
  footer.append(cancel, confirm);
  card.append(header, body, footer);
  surface.append(card);
  shadow.append(sheet, surface);
  let content = { ...options.props };
  let busy = false;
  let closed = false;
  let locale = options.locale ?? "zh-CN";
  let theme = options.theme;
  let exitTimer: ReturnType<typeof setTimeout> | undefined;
  const focusBefore = document.activeElement;
  /** 文案通过 textContent 渲染，宿主样式与语言不成为隐式依赖。 */
  function render() {
    const dark = theme === "dark";
    const tokens = {
      text: dark ? "#ffffffd9" : "#000000e0",
      bg: dark ? "#1f1f1f" : "#fff",
      border: dark ? "#424242" : "#d9d9d9",
      primary: dark ? "#1668dc" : "#1677ff",
      danger: dark ? "#d32029" : "#ff4d4f",
    };
    for (const [key, value] of Object.entries(tokens))
      host.style.setProperty(`--${key}`, value);
    title.textContent = content.title ?? "";
    header.hidden = !content.title;
    icon.hidden = !content.danger;
    body.textContent = content.content ?? "";
    footer.hidden = options.kind !== "confirm";
    cancel.textContent =
      content.cancelText ?? (locale.startsWith("zh") ? "取消" : "Cancel");
    confirm.textContent =
      content.okText ?? (locale.startsWith("zh") ? "确认" : "Confirm");
    confirm.className = `primary${content.danger ? " danger" : ""}${busy ? " busy" : ""}`;
    confirm.disabled = cancel.disabled = busy;
    card.setAttribute("aria-busy", String(busy));
    card.setAttribute("aria-label", content.title ?? content.content ?? "");
  }
  /** 释放资源可绕过动画，供来源移除和宿主销毁使用。 */
  function destroy() {
    closed = true;
    clearTimeout(timer);
    clearTimeout(exitTimer);
    document.removeEventListener("keydown", keydown);
    document.removeEventListener("pointerdown", outside, true);
    host.remove();
    if (
      focusBefore instanceof HTMLElement &&
      document.activeElement === document.body
    )
      focusBefore.focus();
  }
  /** 关闭只通知一次；退出动画结束后移除节点。 */
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    card.classList.add("leaving");
    surface.style.pointerEvents = "none";
    exitTimer = setTimeout(destroy, 160);
    options.onAction("closed");
  }
  /** 取消直接关闭；仅确认锁定并等待平台更新 busy，防止重复提交。 */
  function action(value: "confirm" | "cancel") {
    if (closed || busy) return;
    // 取消不执行异步业务，不能借用确认的 loading 状态。
    if (value === "cancel") {
      try {
        options.onAction(value);
      } finally {
        close();
      }
      return;
    }
    busy = true;
    render();
    options.onAction(value);
  }
  /** Escape 仅在没有异步操作时关闭，避免中断确认。 */
  function keydown(event: KeyboardEvent) {
    if (event.key === "Escape" && !busy) close();
  }
  /** Shadow DOM 使用 composedPath 区分内容操作与宿主外部点击。 */
  function outside(event: Event) {
    if (
      options.kind !== "message" &&
      !busy &&
      !event.composedPath().includes(host)
    )
      close();
  }
  confirm.addEventListener("click", () => action("confirm"));
  cancel.addEventListener("click", () => action("cancel"));
  document.addEventListener("keydown", keydown);
  document.addEventListener("pointerdown", outside, true);
  const duration = Number.isFinite(options.duration)
    ? Math.max(0, Math.min(options.duration!, 60000))
    : options.kind === "message"
      ? 3000
      : 0;
  const timer = duration ? setTimeout(close, duration) : undefined;
  render();
  document.body.append(host);
  if (options.kind === "confirm") cancel.focus();
  return {
    close,
    destroy,
    update(value) {
      if (closed) return;
      content = { ...content, ...value.props };
      busy = value.busy ?? busy;
      theme = value.theme ?? theme;
      locale = value.locale ?? locale;
      render();
    },
  };
}
