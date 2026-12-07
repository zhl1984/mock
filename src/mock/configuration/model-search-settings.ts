import type { SearchSettings } from "@/api/semantic-search/types";
import { readMockStorage, writeMockStorage } from "@/api/mock-storage";

const root = "https://u619798-8bf2-18068a78.westb.seetacloud.com/api/platform";

// 已接入的演示服务目录，随前端源码读取。开关表示本地配置。
const settings: SearchSettings = {
  endpoint: root,
  model: "Qwen3-VL-Embedding-2B · 9f2f7e7",
  generation: {
    endpoint: `${root}/generation`,
    model: "Qwen3-VL-2B-Instruct",
    enabled: true,
  },
  multimodal: {
    endpoint: `${root}/multimodal`,
    model: "Qwen4-35B-A3B-UD-IQ4_XS",
    enabled: true,
  },
  reranker: {
    endpoint: `${root}/reranker`,
    model: "Qwen3-VL-Reranker-2B",
    enabled: true,
  },
  threshold: 0.6,
  historyDays: 30,
  connections: [],
};

const key = "model-search-settings-v1";

/** 校验持久化目录中的基础连接配置，旧目录允许没有补充服务。 */
function isSettings(value: unknown): value is SearchSettings {
  const data = value as Partial<SearchSettings> | null;
  return (
    typeof data?.endpoint === "string" &&
    typeof data.model === "string" &&
    typeof data.threshold === "number" &&
    typeof data.historyDays === "number"
  );
}

/** 返回独立副本，表单草稿不会直接修改本地目录。 */
export async function readModelSearchSettings(): Promise<SearchSettings> {
  return (await readMockStorage(key, isSettings)) ?? structuredClone(settings);
}

/** 保存本地目录参数，连接测试仍在用户触发时执行。 */
export async function writeModelSearchSettings(
  next: SearchSettings,
): Promise<void> {
  await writeMockStorage(key, next);
}
