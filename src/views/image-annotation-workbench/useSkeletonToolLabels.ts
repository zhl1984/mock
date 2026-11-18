import { onBeforeUnmount, ref, shallowRef } from "vue";
import { useAnnotationLabelColors } from "./useAnnotationLabelColors";
import {
  getImageAnnotationSkeletonLabels,
  type SkeletonLabelOption,
} from "@/api/image-annotation-skeleton";

/** 骨骼选择独立于其他绘制标签，只在配置打开时读取已保存的模板。 */
export function useSkeletonToolLabels() {
  const { refresh: refreshColors } = useAnnotationLabelColors();
  const options = shallowRef<SkeletonLabelOption[]>([]);
  const selected = ref("");
  const loading = ref(false);
  const message = ref("");
  let version = 0;
  /** 新打开或卸载令旧请求失效，避免慢请求覆盖最新模板。 */
  function cancel() {
    version++;
  }
  /** 每次重开同步最新模板；选中项被移除时才回到第一项。 */
  async function refresh(): Promise<void> {
    // 重开面板也刷新各展示区，避免其他标签页修改模板后只更新下拉色点。
    void refreshColors?.();
    const request = ++version;
    loading.value = true;
    message.value = "";
    const previousSelection = selected.value;
    selected.value = "";
    options.value = [];
    try {
      const labels = await getImageAnnotationSkeletonLabels();
      if (request !== version) return;
      options.value = labels;
      selected.value = labels.some((item) => item.id === previousSelection)
        ? previousSelection
        : labels[0]?.id || "";
      if (!labels.length) message.value = "该模板暂无骨骼点标签";
    } catch (error) {
      if (request === version)
        message.value =
          error instanceof Error ? error.message : "标签模板加载失败";
    } finally {
      if (request === version) loading.value = false;
    }
  }
  /** 下拉只接受当前模板中的ID，旧标签或其他工具不会写入。 */
  function select(id: string): void {
    if (options.value.some((item) => item.id === id)) selected.value = id;
  }
  onBeforeUnmount(cancel);
  return { options, selected, loading, message, refresh, select, cancel };
}
