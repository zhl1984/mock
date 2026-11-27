import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { initialSearchState } from "./seed";
import type { SearchState } from "@/api/semantic-search/types";
const KEY = "semantic-search-design-v1";
let writes: Promise<unknown> = Promise.resolve();

/** 文件边界只接收完整设计快照；损坏数据不以种子掩盖。 */
function isState(value: unknown): value is SearchState {
  if (!value || typeof value !== "object") return false;
  const s = value as SearchState;
  return (
    s.schema === 1 &&
    Array.isArray(s.datasets) &&
    s.datasets.every(
      (d) =>
        Number.isSafeInteger(d.id) &&
        typeof d.name === "string" &&
        Array.isArray(d.sceneIds) &&
        Array.isArray(d.sampleIds) &&
        Array.isArray(d.vectorIds) &&
        typeof d.autoVector === "boolean" &&
        !!d.inherited,
    ) &&
    Array.isArray(s.candidates) &&
    s.candidates.every(
      (c) =>
        typeof c.sampleId === "string" &&
        Array.isArray(c.contexts) &&
        Array.isArray(c.generatedIds),
    ) &&
    Array.isArray(s.histories) &&
    s.histories.every(
      (h) =>
        typeof h.id === "string" &&
        typeof h.userId === "string" &&
        Array.isArray(h.hits) &&
        !!h.query,
    ) &&
    !!s.settings &&
    Number.isFinite(s.settings.threshold) &&
    Number.isFinite(s.settings.historyDays) &&
    Array.isArray(s.settings.connections)
  );
}

/** 本地项目文件/远端内置样例统一入口，不写浏览器业务存储。 */
export async function loadSearchState(): Promise<SearchState> {
  return (
    (await readMockStorage(KEY, isState)) ?? structuredClone(initialSearchState)
  );
}

/** 顺序提交不可变快照，失败不更新页面，后续操作仍可重试。 */
export async function mutateSearchState<T>(
  change: (state: SearchState) => T | Promise<T>,
): Promise<T> {
  const pending = writes.then(async () => {
    const state = await loadSearchState();
    const result = await change(state);
    await writeMockStorage(KEY, state);
    return result;
  });
  // 此处只恢复队列，不吞掉调用方收到的保存异常。
  writes = pending.then(
    () => undefined,
    () => undefined,
  );
  return pending;
}
