import { afterEach, beforeEach, vi } from "vitest";
import utils from "@/utils";
import * as initialStorage from "@/mock/shared/storage";
const records = new Map<string, unknown>();
let rejectWrites = false;
const originalRead = Object.getOwnPropertyDescriptor(
  initialStorage,
  "readBundledMockRecord",
)!;
const originalWrite = Object.getOwnPropertyDescriptor(
  initialStorage,
  "writeBundledMockRecord",
)!;

/** 测试会话保持副本隔离，生产 API 继续执行真实结构校验。 */
function readRecord(key: string): unknown {
  return utils.cloneDeep(records.get(key));
}
/** 保存失败不提前修改状态，测试业务调用方的真实错误处理。 */
function writeRecord(key: string, value: unknown): void {
  if (rejectWrites) throw new Error("file storage unavailable");
  records.set(key, utils.cloneDeep(value));
}
/** 同时覆盖已静态导入和模块重建的存储，独立于各用例 restoreAllMocks。 */
export function useMockFileStorage(): void {
  beforeEach(() => {
    records.clear();
    rejectWrites = false;
    localStorage.clear();
    sessionStorage.clear();
    // 替换测试依赖边界而非 spy；业务用例恢复其他 mock 时不能恢复真实样例来源。
    Object.defineProperty(initialStorage, "readBundledMockRecord", {
      configurable: true,
      value: readRecord,
    });
    Object.defineProperty(initialStorage, "writeBundledMockRecord", {
      configurable: true,
      value: writeRecord,
    });
    vi.doMock("@/mock/shared/storage", () => ({
      readBundledMockRecord: readRecord,
      writeBundledMockRecord: writeRecord,
    }));
  });
  afterEach(() => {
    records.clear();
    rejectWrites = false;
    Object.defineProperty(
      initialStorage,
      "readBundledMockRecord",
      originalRead,
    );
    Object.defineProperty(
      initialStorage,
      "writeBundledMockRecord",
      originalWrite,
    );
    vi.doUnmock("@/mock/shared/storage");
    vi.unstubAllGlobals();
  });
}
/** 兼容旧名称，返回当前测试会话的独立快照。 */
export async function readTestMockRecord<T = unknown>(key: string): Promise<T> {
  return readRecord(key) as T;
}
/** 构造已有记录，覆盖损坏结构、空集合及关联边界。 */
export async function writeTestMockRecord(
  key: string,
  value: unknown,
): Promise<void> {
  records.set(key, utils.cloneDeep(value));
}
/** 只拒绝后续保存，保留上次成功快照供失败分支验证。 */
export function failMockFileWrites(): () => void {
  rejectWrites = true;
  return () => {
    rejectWrites = false;
  };
}
