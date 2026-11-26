import { i18n } from "@/locales";
import { compareAndSwapMockStorage, readMockStorage } from "@/api/mock-storage";

const KEY = "model-card-overrides-v1";

/** 布尔值记录普通模型启停，null 表示从列表删除检索模型。 */
type ModelCardOverrides = Record<string, boolean | null>;

/** 拒绝非开关值，防止旧样例改变列表状态。 */
function isModelCardOverrides(value: unknown): value is ModelCardOverrides {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (entry) => entry === null || typeof entry === "boolean",
    )
  );
}

/** 查询模型卡片的模拟改动，返回按模型 ID 索引的状态。 */
export async function loadModelCardOverrides(): Promise<ModelCardOverrides> {
  return (await readMockStorage(KEY, isModelCardOverrides)) ?? {};
}

/** 保存一张卡片的模拟状态或删除结果，避免并发覆盖其他卡片。 */
export async function saveModelCardOverride(
  id: string | number,
  value: boolean | null,
): Promise<void> {
  const previous = await readMockStorage(KEY, isModelCardOverrides);
  const saved = await compareAndSwapMockStorage(KEY, previous, {
    ...previous,
    [id]: value,
  });
  if (!saved)
    throw new Error(i18n.global.t("modelConfig.feedback.operationFailed"));
}
