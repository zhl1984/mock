import type { PanelType } from "./sdk";

/** platform 对应 SDK 通信身份，不是 layout 所属的业务场景类型。 */
export const platformOptions: { label: string; value: PanelType }[] = [
  "label",
  "object",
  "property",
  "qc",
  "qc-history",
  "modal",
].map((value) => ({ label: value, value: value as PanelType }));

/** 同源是当前真实 SDK 的边界；禁止显示可加载但无法通信的跨端口地址。 */
export function readPanelUrl(value: string, base: string): string {
  if (!value.trim()) throw new Error("请输入面板 URL");
  const url = new URL(value.trim(), base);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.origin !== new URL(base).origin
  ) {
    throw new Error("面板需要同源 HTTP(S) URL；不同端口请先配置同源代理");
  }
  return url.href;
}

/** 解析用户载荷；协议回执必须由 SDK 生成，收集必须声明有效用途。 */
export function readEvent(
  value: string,
  json: string,
): { type: string; payload: unknown } {
  const type = value.trim();
  if (!type) throw new Error("请输入事件名称");
  if (type === "RECEIPT_HANDSHAKE" || type === "RECEIPT_RESULT") {
    throw new Error("握手和回执由 SDK 自动处理，不能手动发送");
  }
  const payload: unknown = JSON.parse(json);
  if (
    type === "COLLECT_DATA" &&
    (!payload ||
      typeof payload !== "object" ||
      !("purpose" in payload) ||
      typeof payload.purpose !== "string" ||
      !payload.purpose.trim())
  ) {
    throw new Error("COLLECT_DATA 的 purpose 必须为非空字符串");
  }
  return { type, payload };
}
