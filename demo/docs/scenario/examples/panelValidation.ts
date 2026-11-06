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

/** 固定的同源面板入口由输入框和 URL 构造共用，调用方只填写路径后缀。 */
export const panelUrlPrefix = "/scenario-iframe/";

/** 拼接固定入口并保留业务 query，禁止完整 URL、空路径和目录越界。 */
export function readPanelUrl(value: string, base: string): string {
  const suffix = value.trim();
  if (!suffix || /^(?:[a-z][a-z\d+.-]*:|[/\\?#])/i.test(suffix)) {
    throw new Error("只需填写 /scenario-iframe/ 后的路径和参数");
  }
  const url = new URL(panelUrlPrefix + suffix, new URL(base).origin);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !url.pathname.startsWith(panelUrlPrefix) ||
    url.pathname.length === panelUrlPrefix.length
  ) {
    throw new Error("面板路径不能超出 /scenario-iframe/ 范围");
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
