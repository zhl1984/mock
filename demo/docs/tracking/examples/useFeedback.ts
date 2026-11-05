import { ref } from "vue";
import { text } from "./content";

/** 本地调用状态与网络写入结果分开；错误留在当前示例结果区。 */
export function useFeedback() {
  const result = ref<string>(text.waiting);
  const failed = ref(false);
  /** 先由操作校验配置，再更新结果；同步 SDK 配置异常不丢失。 */
  function run(action: () => string): void {
    try {
      result.value = action();
      failed.value = false;
    } catch (error) {
      // SDK 传输错误由其内部诊断，此处只处理可观察的同步异常。
      result.value = error instanceof Error ? error.message : text.error;
      failed.value = true;
    }
  }
  return { result, failed, run };
}
