import { computed, ref } from "vue";
import { initialConfig, type WorkflowConfig, type Parameter } from "./workflow";
/** 独立的配置历史，不持久化浏览器隐私或生产状态。 */
export function useWorkflow() {
  const config = ref(initialConfig());
  const past = ref<WorkflowConfig[]>([]),
    future = ref<WorkflowConfig[]>([]);
  const dirty = ref(false);
  /** JSON 配置只有原始可序列化类型，可安全从响应式对象复制。 */
  function copy(value: WorkflowConfig): WorkflowConfig {
    return JSON.parse(JSON.stringify(value)) as WorkflowConfig;
  }
  /** 加载已保存配置时重建独立快照，清除前一场景的编辑历史。 */
  function hydrate(value: WorkflowConfig): void {
    config.value = copy(value);
    past.value = [];
    future.value = [];
    dirty.value = false;
  }
  /** 字段修改前记录完整配置，最多保留 50 步，新的编辑清空重做。 */
  function update(node: string, key: string, value: Parameter): void {
    if (JSON.stringify(config.value[node][key]) === JSON.stringify(value))
      return;
    past.value = [...past.value.slice(-49), copy(config.value)];
    future.value = [];
    config.value = {
      ...config.value,
      [node]: { ...config.value[node], [key]: value },
    };
    dirty.value = true;
  }
  /** 撤销和重做对称移动历史，不影响当前节点选择。 */
  function restore(redo = false): void {
    const from = redo ? future : past,
      to = redo ? past : future;
    const next = from.value[from.value.length - 1];
    if (!next) return;
    to.value = [...to.value, copy(config.value)];
    from.value = from.value.slice(0, -1);
    config.value = copy(next);
    dirty.value = true;
  }
  return {
    config,
    dirty,
    hydrate,
    update,
    restore,
    canUndo: computed(() => past.value.length > 0),
    canRedo: computed(() => future.value.length > 0),
  };
}
