import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, vi } from "vitest";
import { createMockFileApi } from "../../scripts/mock-file-storage";

let directory: string;
let api: ReturnType<typeof createMockFileApi>;
let rejectWrites = false;

/** 每个测试使用真实临时文件，仅替代网络传输层；不以浏览器存储伪造落盘。 */
export function useMockFileStorage() {
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "mock-api-test-"));
    api = createMockFileApi(directory);
    rejectWrites = false;
    localStorage.clear();
    sessionStorage.clear();
    vi.stubGlobal(
      "fetch",
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = new URL(
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url,
          "http://localhost",
        );
        const method = init?.method ?? "GET";
        if (rejectWrites && method !== "GET")
          throw new Error("file storage unavailable");
        const body = init?.body
          ? (JSON.parse(String(init.body)) as Record<string, unknown>)
          : {};
        const key = url.pathname.startsWith("/__mock-data/records/")
          ? decodeURIComponent(
              url.pathname.slice("/__mock-data/records/".length),
            )
          : undefined;
        const result = await api({
          method,
          key,
          data: body.data,
          expectedData: body.expectedData,
          records: body.records,
        });
        return new Response(JSON.stringify(result.body), {
          status: result.status,
        });
      },
    );
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(directory, { recursive: true, force: true });
  });
}

/** 检查服务实际写入的文件内容，用于保存和模块重建断言。 */
export async function readTestMockRecord(key: string): Promise<unknown> {
  return (await api({ method: "GET", key })).body.data;
}

/** 直接构造文件端已有业务记录，支持结构损坏及迁移冲突测试。 */
export async function writeTestMockRecord(
  key: string,
  value: unknown,
): Promise<void> {
  const result = await api({ method: "PUT", key, data: value });
  if (result.status !== 200) throw new Error(result.body.message);
}

/** 模拟磁盘接口拒绝写入，仍允许读取上次成功保存的文件。 */
export function failMockFileWrites(): void {
  rejectWrites = true;
}
