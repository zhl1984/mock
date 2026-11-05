import type { EventProperties } from "../../../../src/utils/tracking/types";

/** 仅接受 JSON 对象，不执行用户输入，避免无效属性进入 SDK 生命周期。 */
export function parseProperties(source: string): EventProperties {
  const value: unknown = JSON.parse(source);
  // JSON 本身已保证内部可序列化，顶层仍必须满足事件属性对象契约。
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("附带信息必须为 JSON 对象");
  }
  return value as EventProperties;
}

/** 与 SDK 相同的有限正数范围；输入框清空时不得隐式转换为零。 */
export function validateInterval(value: number | null): number {
  if (
    value === null ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 2147483647
  ) {
    throw new RangeError("间隔必须大于 0 且不超过 2147483647 毫秒");
  }
  return value;
}
