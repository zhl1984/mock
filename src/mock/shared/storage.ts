import fixtureKeys from "../fixtures/index.json";
import utils from "@/utils";

/** 样例作为源码模块随现有 Vite 构建分发，不请求 JSON 或文件接口。 */
const files = import.meta.glob<unknown>(
  ["../fixtures/*.json", "!../fixtures/index.json"],
  {
    eager: true,
    import: "default",
  },
);
const samples = new Map(
  Object.entries(files).map(([path, value]) => [
    fixtureKeys[
      path.slice(path.lastIndexOf("/") + 1) as keyof typeof fixtureKeys
    ],
    value,
  ]),
);
// 页面会话是唯一可变来源；重新加载模块后恢复源码样例。
const changes = new Map<string, unknown>();

/** 读取独立副本，避免未保存表单和调用方修改污染共享状态。 */
export function readBundledMockRecord(key: string): unknown {
  const value = changes.has(key) ? changes.get(key) : samples.get(key);
  return value === undefined ? undefined : utils.cloneDeep(value);
}

/** 提交时复制完整快照，空数组也是有效保存结果。 */
export function writeBundledMockRecord(key: string, value: unknown): void {
  changes.set(key, utils.cloneDeep(value));
}
