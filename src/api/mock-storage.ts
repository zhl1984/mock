/** 读取并校验设计数据；仅无本地记录时迁移同名旧会话值，错误交由调用方反馈。 */
export function readMockStorage<T>(
  key: string,
  validate: (value: unknown) => value is T,
): T | null {
  const local = localStorage.getItem(key);
  const raw = local ?? sessionStorage.getItem(key);
  if (raw === null) return null;
  const value: unknown = JSON.parse(raw);
  // 损坏缓存必须保留供诊断，不能用默认样例覆盖用户数据。
  if (!validate(value)) throw new Error(`Invalid mock data: ${key}`);
  if (local === null) writeMockStorage(key, value);
  return value;
}

/** 保存可序列化的 mock 业务快照；失败直接抛出，调用方不得提前报告成功。 */
export function writeMockStorage<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}
