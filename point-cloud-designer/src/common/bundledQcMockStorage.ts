import aiSeed from '../../../mock/data/point-cloud-ai-v1.json';

/** 显式导入点云内置样例，兼容现有Vite2构建，不依赖父工程的glob转换。 */
const samples = new Map<string, unknown>([['point-cloud-ai-v1', aiSeed]]);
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
