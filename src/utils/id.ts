/** 优先原生 UUID；不可用或调用受限时使用随机十六进制字符串，不用于安全凭据。 */
export function generateId(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === "function") {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // 原生 API 存在但被宿主限制时，仍按相同规则降级。
  }
  return Math.random().toString(16).slice(2);
}
