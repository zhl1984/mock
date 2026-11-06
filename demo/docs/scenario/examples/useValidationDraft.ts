import { onMounted, watch, type Ref } from "vue";

/** 按默认值检查缓存结构，丢弃损坏或旧版本不兼容的数据。 */
export function matchesDraft(value: unknown, sample: unknown): boolean {
  if (Array.isArray(sample)) {
    return (
      Array.isArray(value) &&
      value.every((item) => matchesDraft(item, sample[0]))
    );
  }
  if (sample !== null && typeof sample === "object") {
    if (value === null || typeof value !== "object" || Array.isArray(value))
      return false;
    return Object.entries(sample).every(([key, entry]) =>
      matchesDraft((value as Record<string, unknown>)[key], entry),
    );
  }
  return typeof value === typeof sample;
}

/** 仅浏览器挂载后恢复草稿；不缓存窗口、请求和日志，不触发业务操作。 */
export function useValidationDraft(
  key: string,
  fields: Record<string, Ref<unknown>>,
) {
  onMounted(() => {
    const storageKey = `scenario-panel-validation:v1:${key}`;
    try {
      const raw = sessionStorage.getItem(storageKey);
      const cached: unknown = raw ? JSON.parse(raw) : undefined;
      if (cached && typeof cached === "object" && !Array.isArray(cached)) {
        for (const [name, field] of Object.entries(fields)) {
          const value = (cached as Record<string, unknown>)[name];
          if (matchesDraft(value, field.value)) field.value = value;
        }
      }
    } catch (cause) {
      // 存储被禁用或 JSON 损坏时继续使用默认表单，不影响验证流程。
      console.warn("验证草稿恢复失败", cause);
    }
    watch(
      () =>
        Object.fromEntries(
          Object.entries(fields).map(([name, field]) => [name, field.value]),
        ),
      (value) => {
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(value));
        } catch (cause) {
          // 配额耗尽等存储失败不能阻断用户继续编辑和发送。
          console.warn("验证草稿缓存失败", cause);
        }
      },
      { deep: true, flush: "post" },
    );
  });
}
