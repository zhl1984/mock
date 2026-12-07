import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import {
  isMockFileKey,
  isMockStorageKey,
} from "../src/api/mock-storage-keys.js";

interface ImportRecord {
  key: string;
  value: unknown;
  source: string;
}
interface FileRequest {
  method: string;
  key?: string;
  data?: unknown;
  expectedData?: unknown;
  records?: unknown;
  origin?: string;
  host?: string;
  fetchSite?: string;
}
interface FileResult {
  status: number;
  body: { data?: unknown; message?: string };
}

/** 迁移只接受已知业务键及来源标记，任何非法项都在写入前拒绝。 */
function isImportRecord(value: unknown): value is ImportRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<ImportRecord>;
  return (
    typeof record.key === "string" &&
    isMockStorageKey(record.key) &&
    Object.prototype.hasOwnProperty.call(record, "value") &&
    ["localStorage", "sessionStorage"].includes(String(record.source))
  );
}

/** 区分首次无文件和读取/JSON 损坏，后者必须原样保留并反馈。 */
async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as unknown;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

/** 先完整写临时文件再替换目标文件，失败不会破坏上次保存结果。 */
async function writeJson(directory: string, filename: string, value: unknown) {
  const json = JSON.stringify(value, null, 2);
  if (json === undefined) throw new Error("Invalid JSON value");
  await mkdir(directory, { recursive: true });
  const temporary = join(directory, `.${randomUUID()}.tmp`);
  await writeFile(temporary, `${json}\n`, { encoding: "utf8", mode: 0o600 });
  await rename(temporary, join(directory, filename));
}

/** 创建独立文件服务；队列只串行调度写入，不缓存任何业务数据。 */
export function createMockFileApi(root: string) {
  const pending = new Map<string, Promise<unknown>>();
  const dataDirectory = join(root, "data");
  const filename = (key: string) => `${encodeURIComponent(key)}.json`;

  /** 同键写入有序完成；上次失败不阻断重试，也不产生未处理拒绝。 */
  async function serialize<T>(key: string, operation: () => Promise<T>) {
    const previous = pending.get(key);
    const current = (
      previous ? previous.catch(() => undefined) : Promise.resolve()
    ).then(operation);
    pending.set(key, current);
    try {
      return await current;
    } finally {
      if (pending.get(key) === current) pending.delete(key);
    }
  }

  /** 迁移已有文件时保留文件优先级，冲突浏览器值独立备份且可重复执行。 */
  async function importRecord(record: ImportRecord) {
    await serialize(record.key, async () => {
      const current = await readJson(join(dataDirectory, filename(record.key)));
      if (current === undefined) {
        await writeJson(dataDirectory, filename(record.key), record.value);
      } else if (JSON.stringify(current) !== JSON.stringify(record.value)) {
        const digest = createHash("sha256")
          .update(JSON.stringify(record))
          .digest("hex")
          .slice(0, 16);
        await writeJson(
          join(root, "migrations"),
          `${encodeURIComponent(record.key)}-${digest}.json`,
          record,
        );
      }
    });
  }

  /** 业务键映射为编码文件名；跨源写请求及未知路径在访问文件前拒绝。 */
  return async function handle(request: FileRequest): Promise<FileResult> {
    const { method, key } = request;
    const mutating = method !== "GET";
    if (
      mutating &&
      (request.fetchSite === "cross-site" ||
        (request.origin && new URL(request.origin).host !== request.host))
    ) {
      return {
        status: 403,
        body: { message: "Cross-origin mock writes are forbidden" },
      };
    }
    if (method === "POST") {
      if (
        !Array.isArray(request.records) ||
        !request.records.every(isImportRecord)
      )
        return {
          status: 400,
          body: { message: "Invalid mock migration records" },
        };
    } else if (!key || !isMockStorageKey(key)) {
      return { status: 400, body: { message: "Unknown mock storage key" } };
    }
    try {
      if (method === "POST" && Array.isArray(request.records)) {
        for (const record of request.records as ImportRecord[])
          await importRecord(record);
        return { status: 200, body: { data: true } };
      }
      if (method === "GET" && key) {
        await pending.get(key);
        const value = await readJson(join(dataDirectory, filename(key)));
        return value === undefined
          ? { status: 404, body: {} }
          : { status: 200, body: { data: value } };
      }
      if (method === "PUT" && key && request.data !== undefined) {
        const saved = await serialize(key, async () => {
          // 仅显式提供读取快照的调用方启用冲突保护；原有PUT保持无条件保存。
          if (request.expectedData !== undefined) {
            const latest = await readJson(join(dataDirectory, filename(key)));
            if (
              JSON.stringify(latest ?? null) !==
              JSON.stringify(request.expectedData)
            )
              return false;
          }
          await writeJson(dataDirectory, filename(key), request.data);
          return true;
        });
        return { status: 200, body: { data: saved } };
      }
      return { status: 400, body: { message: "Invalid mock file request" } };
    } catch {
      return {
        status: 500,
        body: {
          message: "Mock file storage failed; existing data has been preserved",
        },
      };
    }
  };
}

/** 仅解析 mock 专属请求；限制请求体大小，避免影响正常 API 或静态资源。 */
async function readBody(
  request: IncomingMessage,
): Promise<Record<string, unknown>> {
  let body = "";
  for await (const chunk of request) {
    body += String(chunk);
    if (Buffer.byteLength(body) > 25 * 1024 * 1024)
      throw new Error("Mock data too large");
  }
  const value: unknown = JSON.parse(body);
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid body");
  return value as Record<string, unknown>;
}

/** 仅本地开发挂载文件接口；构建预览与远端统一使用内置样例。 */
export function mockFileStoragePlugin(): Plugin {
  let root: string;
  const middleware = async (
    request: IncomingMessage,
    response: ServerResponse,
    next: () => void,
  ) => {
    const path = (request.url ?? "").split("?")[0];
    const prefix = "/__mock-data/records/";
    if (!path.startsWith(prefix)) return next();
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    try {
      const key = decodeURIComponent(path.slice(prefix.length));
      if (!isMockFileKey(key)) {
        response.statusCode = 404;
        response.end(JSON.stringify({ message: "Unknown mock file" }));
        return;
      }
      // Newly persisted management data can contain account details or model keys.
      if (
        key !== "project-design-v1" &&
        !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
          request.socket.remoteAddress ?? "",
        )
      ) {
        response.statusCode = 403;
        response.end(
          JSON.stringify({ message: "Local mock files require loopback" }),
        );
        return;
      }
      const method = request.method ?? "GET";
      if (method !== "GET" && method !== "PUT") {
        response.statusCode = 405;
        response.end(JSON.stringify({ message: "Unsupported mock method" }));
        return;
      }
      const body = method === "GET" ? {} : await readBody(request);
      const result = await api({
        method,
        key,
        data: body.data,
        expectedData: body.expectedData,
        origin: request.headers.origin,
        host: request.headers.host,
        fetchSite: request.headers["sec-fetch-site"] as string | undefined,
      });
      response.statusCode = result.status;
      response.end(JSON.stringify(result.body));
    } catch {
      response.statusCode = 400;
      response.end(JSON.stringify({ message: "Invalid mock file request" }));
    }
  };
  let api: ReturnType<typeof createMockFileApi>;
  return {
    name: "project-mock-file-storage",
    configResolved(config) {
      root = join(config.root, "mock");
      api = createMockFileApi(root);
    },
    configureServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
