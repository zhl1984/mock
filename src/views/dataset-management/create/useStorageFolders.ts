import { onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  getDatasetStorageFolders,
  type DatasetStorageFolder,
} from "@/api/dataset-storage";

interface StorageScope {
  merchantId: number | null;
  address: string;
  source: string;
  format: string;
  dataType: string;
}
/** 实际目录分页与格式样例隔离，切换商户、来源和格式后丢弃旧响应。 */
export function useStorageFolders(
  context: () => StorageScope,
  clearSelection: () => void,
) {
  const { t } = useI18n();
  const folders = shallowRef<DatasetStorageFolder[]>([]);
  const cursor = ref<string | null>(null);
  const loaded = ref(false);
  const loading = ref(false);
  const error = ref("");
  let revision = 0;
  /** 范围变化清除上次目录和单选，不能复用其他商户的扫描结果。 */
  watch(
    () => JSON.stringify(context()),
    () => {
      revision++;
      folders.value = [];
      cursor.value = null;
      loaded.value = false;
      loading.value = false;
      error.value = "";
      clearSelection();
    },
    { flush: "sync" },
  );
  // 页面卸载后不再将迟到目录响应写回已释放的状态。
  onBeforeUnmount(() => {
    revision++;
  });
  /** 初次扫描重置已选；分页失败保留已有文件夹并可重试。 */
  async function scan(append = false): Promise<void> {
    const scope = context();
    if (loading.value || scope.source !== "storage" || !scope.format) return;
    if (!scope.merchantId) {
      error.value = t("datasetImport.storageMerchantRequired");
      return;
    }
    const current = append ? revision : ++revision;
    if (!append) {
      folders.value = [];
      cursor.value = null;
      loaded.value = false;
      clearSelection();
    }
    loading.value = true;
    error.value = "";
    try {
      const result = await getDatasetStorageFolders(
        String(scope.merchantId),
        append ? (cursor.value ?? undefined) : undefined,
      );
      if (current !== revision) return;
      // 显示地址与服务端实际位置必须一致，否则不能列出别的桶来冒充。
      if (result.address !== scope.address)
        throw new Error(t("datasetImport.storageAddressMismatch"));
      const merged = append
        ? [...folders.value, ...result.folders]
        : result.folders;
      folders.value = [
        ...new Map(merged.map((folder) => [folder.path, folder])).values(),
      ];
      cursor.value = result.cursor;
      loaded.value = true;
    } catch (cause) {
      if (current === revision)
        error.value =
          cause instanceof Error
            ? cause.message
            : t("datasetImport.folderScanFailed");
    } finally {
      if (current === revision) loading.value = false;
    }
  }
  /** 沿用服务端游标继续列举，不一次拉取整个对象库。 */
  function more(): void {
    if (cursor.value) void scan(true);
  }
  return { folders, cursor, loaded, loading, error, scan, more };
}
