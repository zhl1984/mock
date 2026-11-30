/** 构建时直接导入项目样例，不发出 JSON fetch 或 mock 接口请求。 */
const files = import.meta.glob<unknown>(
  [
    "/mock/data/*.json",
    "!/mock/data/platform-dataset-catalog-v1.json",
    "!/mock/data/rerank-*.json",
    "!/mock/data/project-workflow-releases-v1.json",
    "!/mock/data/workflow-dataset-runs*.json",
  ],
  {
    eager: true,
    import: "default",
  },
);
const samples = new Map(
  Object.entries(files).map(([path, value]) => [
    decodeURIComponent(path.slice(path.lastIndexOf("/") + 1, -5)),
    value,
  ]),
);
// 静态演示只维护当前页面的临时结果，重载模块后重新使用构建内置样例。
const changes = new Map<string, unknown>();

/** 每次读取独立副本，避免调用方的未保存编辑污染内置样例和保存基线。 */
export function readBundledMockRecord(key: string): unknown {
  const value = changes.has(key) ? changes.get(key) : samples.get(key);
  return value === undefined ? undefined : structuredClone(value);
}

/** 模拟本次页面会话的保存；不写文件、浏览器持久化或其他标签页。 */
export function writeBundledMockRecord(key: string, value: unknown): void {
  changes.set(key, structuredClone(value));
}
