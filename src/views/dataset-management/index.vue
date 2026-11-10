<script setup lang="ts">
import { computed, ref } from "vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import DmAppTable from "@/components/Table/index.vue";
import type { DmFilterOption, DmTableColumn } from "@/components/Table/types";
import { deleteDatasetApi } from "@/api/dataset";
import { useUpload } from "@/composables/upload";
import { useDatasetStore } from "@/stores/dataset";
import type { DatasetDisplayRow } from "@/views/dataset-management/types";
import {
  buildDatasetDisplayRows,
  canDeleteDataset,
  canViewDataset,
  filterDatasetRows,
  shouldCancelUploadBeforeDelete,
  shouldViewUploadTasks,
} from "@/views/dataset-management/utils";
import type { DatasetDisplayStatus } from "@/views/dataset-management/types";

const { t } = useI18n();
const router = useRouter();
const datasetStore = useDatasetStore();
const { cancel: cancelUpload, openTaskList } = useUpload();
const keyword = ref("");
const deletingDatasetIds = ref<number[]>([]);
// 数据集列表按产品稿独立配置分页，不改变其他表格的全局默认值。
const pagination = {
  pageSize: 10,
  pageSizeOptions: ["5", "10", "20", "50", "100"],
};
const statusLabels = computed<Record<DatasetDisplayStatus, string>>(() => ({
  pendingUpload: t("datasetManagement.status.pendingUpload"),
  cancelled: t("datasetManagement.status.cancelled"),
  uploading: t("datasetManagement.status.uploading"),
  validating: t("datasetManagement.status.validating"),
  processing: t("datasetManagement.status.processing"),
  ready: t("datasetManagement.status.ready"),
  uploadFailed: t("datasetManagement.status.failed"),
  processingFailed: t("datasetManagement.status.processingFailed"),
}));
const statusColors: Partial<Record<DatasetDisplayStatus, string>> = {
  pendingUpload: "gold",
  uploading: "orange",
  validating: "purple",
  processing: "blue",
  ready: "green",
  processingFailed: "red",
};
const displayRows = computed(() =>
  buildDatasetDisplayRows(datasetStore.datasets, statusLabels.value),
);
const filteredRows = computed(() =>
  filterDatasetRows(displayRows.value, keyword.value),
);
const dataTypeFilterOptions = computed<DmFilterOption[]>(() =>
  [...new Set(displayRows.value.map((row) => row.dataType))]
    .filter((value) => value.length > 0)
    .map((value) => ({ label: value, value })),
);
// 字段管理器会缓存初始列配置；类型集合变化时重建本页表格以同步异步筛选项。
const dataTypeFilterKey = computed(() =>
  JSON.stringify(dataTypeFilterOptions.value.map((option) => option.value)),
);

const columns = computed<DmTableColumn<DatasetDisplayRow>[]>(() => [
  {
    title: t("datasetManagement.columns.datasetName"),
    dataIndex: "name",
    key: "name",
    width: 280,
  },
  {
    title: t("datasetManagement.columns.dataType"),
    dataIndex: "dataType",
    key: "dataType",
    width: 160,
    dmFilter: {
      type: "enum",
      multiple: true,
      options: dataTypeFilterOptions.value,
    },
  },
  {
    title: t("datasetManagement.columns.samples"),
    dataIndex: "itemCount",
    key: "itemCount",
    align: "right",
    width: 130,
  },
  {
    title: t("datasetManagement.columns.status"),
    dataIndex: "displayStatus",
    key: "displayStatus",
    width: 160,
    dmFilter: {
      type: "enum",
      multiple: true,
      options: Object.entries(statusLabels.value).map(([value, label]) => ({
        label,
        value,
      })),
    },
  },
  {
    title: t("datasetManagement.columns.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 100,
    fixed: "right",
  },
]);

/** 按业务状态打开上传进度，或在已就绪后进入数据集详情。 */
function handleViewDataset(record: DatasetDisplayRow): void {
  // 数据尚未就绪时详情无有效内容，统一从全局任务面板查看进度。
  if (shouldViewUploadTasks(record.displayStatus)) {
    openTaskList();
    return;
  }
  void router.push({ name: "dataset-detail", params: { id: record.id } });
}

/** 进入创建数据集二级页面。 */
function handleCreateDataset(): void {
  void router.push({ name: "dataset-create" });
}

/** 待上传或上传中的记录先取消远端会话及本地任务，成功后才允许继续删除。 */
async function cancelUploadBeforeDelete(
  record: DatasetDisplayRow,
): Promise<void> {
  if (!shouldCancelUploadBeforeDelete(record.displayStatus)) return;
  const importId = record.importRecord?.id;
  // 缺少导入记录时无法安全停止上传，必须中断删除以免留下孤立任务。
  if (importId === null || importId === undefined) {
    throw new Error(t("datasetManagement.delete.failed"));
  }
  await cancelUpload(importId);
}

/** 二次确认后按状态停止上传并软删除数据集，成功时整体刷新共享集合。 */
function handleDeleteDataset(record: DatasetDisplayRow): void {
  if (!canDeleteDataset(record.displayStatus)) return;
  Modal.confirm({
    class: "app-delete-confirm",
    okType: "primary",
    title: t("datasetManagement.delete.title"),
    content: t("datasetManagement.delete.description", { name: record.name }),
    okText: t("common.confirmAction"),
    okButtonProps: { danger: true },
    cancelText: t("common.cancel"),
    async onOk() {
      deletingDatasetIds.value = [...deletingDatasetIds.value, record.id];
      try {
        await cancelUploadBeforeDelete(record);
        await deleteDatasetApi(record.id);
        await datasetStore.refresh();
        message.success(t("datasetManagement.delete.success"));
      } catch (error: unknown) {
        message.error(
          error instanceof Error && error.message
            ? error.message
            : t("datasetManagement.delete.failed"),
        );
        throw error;
      } finally {
        deletingDatasetIds.value = deletingDatasetIds.value.filter(
          (id) => id !== record.id,
        );
      }
    },
  });
}

/** 判断指定数据集是否正在执行删除请求。 */
function isDeletingDataset(datasetId: number): boolean {
  return deletingDatasetIds.value.includes(datasetId);
}
</script>
<template>
  <section class="dataset-management">
    <DmAppTable
      :key="dataTypeFilterKey"
      :table-title="t('datasetManagement.title')"
      :columns="columns"
      :data-source="filteredRows"
      :loading="datasetStore.status === 'loading'"
      :pagination="pagination"
      row-key="id"
    >
      <template #titleTool>
        <div class="dataset-management__tools">
          <a-input
            v-model:value="keyword"
            :placeholder="t('datasetManagement.searchPlaceholder')"
            size="large"
            allow-clear
            class="dataset-management__search"
            ><template #prefix> <SearchOutlined /> </template
          ></a-input>
          <a-button type="primary" size="large" @click="handleCreateDataset">
            <template #icon><PlusOutlined /></template>
            {{ t("datasetManagement.actions.create") }}
          </a-button>
        </div>
      </template>
      <template #emptyText
        ><a-empty
          :description="
            t(
              keyword.trim()
                ? 'datasetManagement.empty.search'
                : 'datasetManagement.empty.default',
            )
          "
      /></template>
      <template #bodyCell="{ column, record }"
        ><template v-if="column.key === 'name'">
          <div class="dataset-management__dataset-name">
            {{ record.name }}
          </div> </template
        ><template v-else-if="column.key === 'displayStatus'">
          <a-tag
            :color="statusColors[record.displayStatus]"
            :class="[
              'dataset-management__status',
              `dataset-management__status--${record.displayStatus}`,
            ]"
          >
            {{ record.statusDisplay }}
          </a-tag> </template
        ><template v-else-if="column.key === 'actions'">
          <div class="table-actions">
            <a-button
              type="link"
              size="small"
              :disabled="!canViewDataset(record.displayStatus)"
              :aria-label="
                t('datasetManagement.actions.viewName', { name: record.name })
              "
              @click="handleViewDataset(record)"
            >
              {{ t("datasetManagement.actions.view") }}
            </a-button>
            <a-button
              type="link"
              danger
              size="small"
              :disabled="!canDeleteDataset(record.displayStatus)"
              :loading="isDeletingDataset(record.id)"
              :aria-label="
                t('datasetManagement.actions.deleteName', { name: record.name })
              "
              @click="handleDeleteDataset(record)"
            >
              {{ t("datasetManagement.actions.delete") }}
            </a-button>
          </div>
        </template></template
      >
    </DmAppTable>
  </section>
</template>
<style scoped lang="less">
.dataset-management {
  min-width: 0;
  height: 100%;
  padding: 20px;
  background-color: var(--dm-bg-container);
  border-radius: 8px;
}

.dataset-management__tools {
  display: flex;
  align-items: center;
  gap: 12px;
}

.dataset-management__search {
  width: min(240px, 100%);
  max-width: 400px;
}

.dataset-management__dataset-name {
  color: var(--dm-text);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.dataset-management__status {
  margin-inline-end: 0;
  border: 0;
  border-radius: 6px;
}

.dataset-management__status--uploadFailed {
  background: var(--dm-fill-2);
  color: var(--dm-text);
}

.dataset-management__status--cancelled {
  background: var(--dm-fill-3);
  color: var(--dm-text-3);
}

@media (width <=768px) {
  .dataset-management__tools {
    align-items: stretch;
    flex-direction: column;
  }

  .dataset-management__search {
    width: 100%;
  }
}
</style>
