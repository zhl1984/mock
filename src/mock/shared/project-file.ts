import { isMockFileKey } from "@/api/mock-storage-keys";

/** 本地 Vite 读写允许的快照，静态构建继续使用源码样例。 */
export function usesProjectFile(key: string): boolean {
  return (
    isMockFileKey(key) && import.meta.env.DEV && import.meta.env.MODE !== "test"
  );
}

/** 只在文件尚未创建时允许读取内置项目样例。 */
export async function readProjectFile(key: string): Promise<unknown> {
  const response = await fetch(
    `/__mock-data/records/${encodeURIComponent(key)}`,
    {
      cache: "no-store",
    },
  );
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error("读取本地项目文件失败");
  const result: { data: unknown } = await response.json();
  if (result.data === undefined) throw new Error("本地项目文件缺少数据");
  return result.data;
}

/** 等待 JSON 写入成功，支持按读取的原始快照校验并发修改。 */
export async function writeProjectFile(
  key: string,
  data: unknown,
  expectedData?: unknown,
): Promise<boolean> {
  const response = await fetch(
    `/__mock-data/records/${encodeURIComponent(key)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data, expectedData }),
    },
  );
  if (!response.ok) throw new Error("保存本地项目文件失败");
  const result: { data: boolean } = await response.json();
  return result.data;
}
