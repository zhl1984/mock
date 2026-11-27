import { isMockStorageKey } from "./mock-storage-keys";
import {
  readBundledMockRecord,
  writeBundledMockRecord,
} from "@/mock/shared/storage";

/** 兼容历史初始化调用；UI 分支不再读取或迁移浏览器业务数据。 */
export async function migrateLegacyMockStorage(): Promise<void> {
  return;
}

/** 开发和部署都直接读本地会话副本，未知键及损坏记录明确报错。 */
export async function readMockStorage<T>(
  key: string,
  validate: (value: unknown) => value is T,
): Promise<T | null> {
  if (!isMockStorageKey(key)) throw new Error(`Unknown mock data: ${key}`);
  const value = readBundledMockRecord(key);
  // 只有确实缺失才使用调用方种子；null 等损坏记录仍须验证。
  if (value === undefined) return null;
  if (!validate(value)) throw new Error(`Invalid mock data: ${key}`);
  return value;
}

/** 写入当前页面会话，刷新恢复样例，不发网络请求、不写浏览器或工程文件。 */
export async function writeMockStorage<T>(
  key: string,
  value: T,
): Promise<void> {
  if (!isMockStorageKey(key)) throw new Error(`Unknown mock data: ${key}`);
  writeBundledMockRecord(key, value);
}

/** 同一 JS 执行片段内比较并替换，冲突由业务调用方处理。 */
export async function compareAndSwapMockStorage<T>(
  key: string,
  expectedData: T,
  data: T,
): Promise<boolean> {
  if (!isMockStorageKey(key)) throw new Error(`Unknown mock data: ${key}`);
  // 比较和保存之间没有 await，阻止旧快照覆盖并发保存结果。
  if (
    JSON.stringify(readBundledMockRecord(key) ?? null) !==
    JSON.stringify(expectedData)
  )
    return false;
  writeBundledMockRecord(key, data);
  return true;
}
