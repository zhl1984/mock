import { isMockStorageKey } from "./mock-storage-keys";
import {
  readBundledMockRecord,
  writeBundledMockRecord,
} from "@/mock/shared/storage";
import {
  readProjectFile,
  usesProjectFile,
  writeProjectFile,
} from "@/mock/shared/project-file";

/** 兼容历史初始化调用；UI 分支不再读取或迁移浏览器业务数据。 */
export async function migrateLegacyMockStorage(): Promise<void> {
  return;
}

/** 读取本地项目文件或会话副本，未知键及损坏记录明确报错。 */
export async function readMockStorage<T>(
  key: string,
  validate: (value: unknown) => value is T,
): Promise<T | null> {
  if (!isMockStorageKey(key)) throw new Error(`Unknown mock data: ${key}`);
  const file = usesProjectFile(key) ? await readProjectFile(key) : undefined;
  const value = file === undefined ? readBundledMockRecord(key) : file;
  // 只有确实缺失才使用调用方种子；null 等损坏记录仍须验证。
  if (value === undefined) return null;
  if (!validate(value)) throw new Error(`Invalid mock data: ${key}`);
  return value;
}

/** 写入项目文件或当前页面会话，等待保存成功。 */
export async function writeMockStorage<T>(
  key: string,
  value: T,
): Promise<void> {
  if (!isMockStorageKey(key)) throw new Error(`Unknown mock data: ${key}`);
  if (usesProjectFile(key)) {
    if (!(await writeProjectFile(key, value)))
      throw new Error("保存本地项目文件失败");
    return;
  }
  writeBundledMockRecord(key, value);
}

/** 仅在读取快照仍有效时写入，冲突由调用方重试。 */
export async function compareAndSwapMockStorage<T>(
  key: string,
  expectedData: T,
  data: T,
): Promise<boolean> {
  if (!isMockStorageKey(key)) throw new Error(`Unknown mock data: ${key}`);
  if (usesProjectFile(key)) {
    const file = await readProjectFile(key);
    if (
      JSON.stringify(
        file === undefined ? (readBundledMockRecord(key) ?? null) : file,
      ) !== JSON.stringify(expectedData)
    )
      return false;
    return writeProjectFile(key, data, file === undefined ? null : file);
  }
  // 比较和保存之间没有 await，阻止旧快照覆盖并发保存结果。
  if (
    JSON.stringify(readBundledMockRecord(key) ?? null) !==
    JSON.stringify(expectedData)
  )
    return false;
  writeBundledMockRecord(key, data);
  return true;
}
