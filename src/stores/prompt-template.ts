import { ref, shallowRef } from "vue";
import { defineStore } from "pinia";
import {
  getPromptTemplateListApi,
  type PromptTemplateRecord,
} from "@/api/prompt-template";

/** 持有完整集合，页面搜索、分页与展示转换不得修改此共享数据。 */
export const usePromptTemplateStore = defineStore("prompt-template", () => {
  const list = shallowRef<PromptTemplateRecord[]>([]);
  const loading = ref(false);
  const initialized = ref(false);
  let pending: Promise<void> | null = null;

  /** 合并正在进行的加载；成功整体替换，失败保留上次集合以便重试。 */
  function load(): Promise<void> {
    // 所有调用方等待同一个请求，避免重复加载覆盖集合。
    if (pending) return pending;
    loading.value = true;
    pending = getPromptTemplateListApi()
      .then((rows) => {
        list.value = rows;
        initialized.value = true;
      })
      .finally(() => {
        loading.value = false;
        pending = null;
      });
    return pending;
  }

  /** 首次读取加载，后续页面复用成功缓存。 */
  function initialize(): Promise<void> {
    // 只有加载成功才可复用缓存，失败后的调用会重新发起请求。
    return initialized.value ? Promise.resolve() : load();
  }

  /** 业务变更或用户重试时重新获取完整集合。 */
  function refresh(): Promise<void> {
    return load();
  }

  // 获取 store 即启动加载；显式 initialize 仍可等待同一请求并接收失败。
  // 自动启动的拒绝不产生未处理异常，失败后允许 initialize 或 refresh 重试。
  void initialize().catch(() => undefined);

  return { list, loading, initialized, initialize, refresh };
});
