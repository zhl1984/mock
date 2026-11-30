import { isMockStorageKey } from "./mock-storage-keys";

interface LegacyRecord {
  key: string;
  value: unknown;
  source: "localStorage" | "sessionStorage";
  raw: string;
  storage: Storage;
}
interface MockFileResponse {
  data?: unknown;
  message?: string;
}
let migration: Promise<void> | undefined;

/** 业务文件接口独立于真实后端，不修改鉴权、通用 Axios 或生产请求。 */
async function requestMockFile(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(`/__mock-data/${path}`, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (response.status === 404 && method === "GET") return undefined;
  const payload: MockFileResponse = await response.json();
  if (!response.ok)
    throw new Error(payload?.message || "Mock file storage unavailable");
  if (
    !payload ||
    typeof payload !== "object" ||
    !Object.prototype.hasOwnProperty.call(payload, "data")
  )
    throw new Error("Invalid mock file response");
  return payload.data;
}

/** 只收集已知 mock 旧键，先读 localStorage 再读 sessionStorage 保持旧优先级。 */
function collectLegacyRecords(): LegacyRecord[] {
  const records: LegacyRecord[] = [];
  for (const source of ["localStorage", "sessionStorage"] as const) {
    const storage = window[source];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key || !isMockStorageKey(key)) continue;
      const raw = storage.getItem(key);
      if (raw === null) continue;
      // 损坏旧值以原文保存到文件并由对应模块校验报错，不阻断其他键迁移。
      let value: unknown;
      try {
        value = JSON.parse(raw) as unknown;
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        value = raw;
      }
      records.push({ key, value, source, raw, storage });
    }
  }
  return records;
}

/** 文件确认保存或冲突备份后才删除旧键；并发修改的浏览器值留待下一次迁移。 */
async function importLegacyRecords(): Promise<void> {
  const records = collectLegacyRecords();
  if (!records.length) return;
  await requestMockFile("import", "POST", {
    records: records.map(({ key, value, source }) => ({ key, value, source })),
  });
  for (const record of records) {
    if (record.storage.getItem(record.key) === record.raw) {
      record.storage.removeItem(record.key);
    }
  }
}

/** 多个页面并发首次访问共用一次导入；仅保留执行中的 Promise，不缓存业务数据。 */
export function migrateLegacyMockStorage(): Promise<void> {
  // 远端内置样例模式不读取旧浏览器记录，也不尝试调用文件服务。
  if (!import.meta.env.DEV) return Promise.resolve();
  migration ??= importLegacyRecords().finally(() => {
    migration = undefined;
  });
  return migration;
}

/** 本地读取项目文件；远端直接读取内置样例及当前页面临时结果，均校验业务结构。 */
export async function readMockStorage<T>(
  key: string,
  validate: (value: unknown) => value is T,
): Promise<T | null> {
  if (!isMockStorageKey(key)) throw new Error(`Unknown mock data: ${key}`);
  if (!import.meta.env.DEV) {
    const { readBundledMockRecord } = await import("./bundled-mock-storage");
    const value = readBundledMockRecord(key);
    if (value === undefined) return null;
    if (!validate(value)) throw new Error(`Invalid mock data: ${key}`);
    return value;
  }
  await migrateLegacyMockStorage();
  const value = await requestMockFile(`records/${encodeURIComponent(key)}`);
  if (value === undefined) return null;
  if (!validate(value)) throw new Error(`Invalid mock data: ${key}`);
  return value;
}

/** 本地等待文件落盘，远端模拟会话内保存；两者都不写浏览器持久化存储。 */
export async function writeMockStorage<T>(
  key: string,
  value: T,
): Promise<void> {
  if (!isMockStorageKey(key)) throw new Error(`Unknown mock data: ${key}`);
  if (!import.meta.env.DEV) {
    const { writeBundledMockRecord } = await import("./bundled-mock-storage");
    writeBundledMockRecord(key, value);
    return;
  }
  await migrateLegacyMockStorage();
  await requestMockFile(`records/${encodeURIComponent(key)}`, "PUT", {
    data: value,
  });
}

/** 比较读取快照后原子写入；冲突返回false，调用方决定合并或提示重载。 */
export async function compareAndSwapMockStorage<T>(
  key: string,
  expectedData: T,
  data: T,
): Promise<boolean> {
  if (!isMockStorageKey(key)) throw new Error(`Unknown mock data: ${key}`);
  if (!import.meta.env.DEV) {
    const { readBundledMockRecord, writeBundledMockRecord } = await import(
      "./bundled-mock-storage"
    );
    // 比较与写入之间没有await，同一页面的并发保存不能插入旧快照。
    if (
      JSON.stringify(readBundledMockRecord(key) ?? null) !==
      JSON.stringify(expectedData)
    )
      return false;
    writeBundledMockRecord(key, data);
    return true;
  }
  await migrateLegacyMockStorage();
  return (
    (await requestMockFile(`records/${encodeURIComponent(key)}`, "PUT", {
      data,
      expectedData,
    })) === true
  );
}
