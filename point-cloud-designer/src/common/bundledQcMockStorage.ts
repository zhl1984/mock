/** 使用子工程 Vite2 的 eager API，只加载点云批注样例；与统一 mock-storage 契约一致。 */
const files = import.meta.globEager('../../../mock/data/point-cloud-qc*.json');
const samples = new Map(
    Object.entries(files).map(([path, value]) => [
        decodeURIComponent(path.slice(path.lastIndexOf('/') + 1, -5)),
        value.default,
    ]),
);
const changes = new Map<string, unknown>();

/** 静态演示读取独立副本，避免编辑草稿污染保存结果。 */
export function readBundledMockRecord(key: string): unknown {
    const value = changes.has(key) ? changes.get(key) : samples.get(key);
    return value === undefined ? undefined : structuredClone(value);
}

/** 静态构建仅在当前页面会话内保存；本地源码开发仍由统一文件 API 落盘。 */
export function writeBundledMockRecord(key: string, value: unknown): void {
    changes.set(key, structuredClone(value));
}
