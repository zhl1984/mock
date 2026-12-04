<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef } from "vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { v4 as uuidv4 } from "uuid";
import DmAppTable from "@/components/Table/index.vue";
import type { DmFilterOption, DmTableColumn } from "@/components/Table/types";
import {
  copyDatasetApi,
  deleteDatasetApi,
  getDatasetTypesApi,
} from "@/api/dataset";
import { useUpload } from "@/composables/upload";
import { useDatasetStore } from "@/stores/dataset";
import { getDatasetTypeLabelMap } from "@/views/dataset-management/components/create-dataset";
import type { DatasetDisplayRow } from "@/views/dataset-management/types";
import {
  buildDatasetDisplayRows,
  canCopyDataset,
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
const copyingDatasetIds = reactive(new Set<number>());
const copyRequestIds = new Map<number, string>();
const dataTypeLabels = shallowRef<ReadonlyMap<string, string>>(new Map());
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
  buildDatasetDisplayRows(
    datasetStore.datasets,
    statusLabels.value,
    dataTypeLabels.value,
    (name, id) =>
      name
        ? t("datasetManagement.scenes.unavailableName", { name })
        : t("datasetManagement.scenes.unavailableId", { id }),
  ),
);
const filteredRows = computed(() =>
  filterDatasetRows(displayRows.value, keyword.value),
);
const dataTypeFilterOptions = computed<DmFilterOption[]>(() =>
  [
    ...new Map(
      displayRows.value.map(({ dataType, dataTypeDisplay }) => [
        dataType,
        dataTypeDisplay,
      ]),
    ),
  ]
    .filter(([value]) => value.length > 0)
    .map(([value, label]) => ({ label, value })),
);
// 字段管理器会缓存初始列配置；类型集合变化时重建本页表格以同步异步筛选项。
const dataTypeFilterKey = computed(() =>
  JSON.stringify(dataTypeFilterOptions.value),
);

const columns = computed<DmTableColumn<DatasetDisplayRow>[]>(() => [
  {
    title: t("datasetManagement.columns.id"),
    dataIndex: "id",
    key: "id",
    width: 180,
  },
  {
    title: t("datasetManagement.columns.datasetName"),
    dataIndex: "name",
    key: "name",
    width: 200,
  },
  {
    title: t("datasetManagement.columns.dataType"),
    dataIndex: "dataType",
    key: "dataType",
    width: 140,
    customRender: ({ record }) => record.dataTypeDisplay,
    dmFilter: {
      type: "enum",
      multiple: true,
      options: dataTypeFilterOptions.value,
    },
  },
  {
    title: t("datasetManagement.columns.samples"),
    dataIndex: "itemCount",
    align: "left",
    sorter: true,
    key: "itemCount",
    width: 120,
  },
  {
    title: t("datasetManagement.columns.status"),
    dataIndex: "displayStatus",
    key: "displayStatus",
    width: 120,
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
    title: t("datasetManagement.columns.scenes"),
    dataIndex: "scenes",
    key: "scenes",
    width: 180,
    customRender: ({ record }) => record.scenesDisplay,
  },
  {
    title: t("datasetManagement.columns.vectorGeneration"),
    dataIndex: "vectorGeneration",
    key: "vectorGeneration",
    width: 180,
    customRender: ({ record }) => record.vectorGenerationDisplay,
  },
  {
    title: t("datasetManagement.columns.createdBy"),
    dataIndex: "createdByName",
    key: "createdByName",
    width: 140,
    customRender: ({ record }) => record.createdByNameDisplay,
  },
  {
    title: t("datasetManagement.columns.createdAt"),
    dataIndex: "createdAt",
    key: "createdAt",
    width: 190,
    customRender: ({ record }) => record.createdAtDisplay,
  },
  {
    title: t("datasetManagement.columns.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 240,
    fixed: "right",
  },
]);
const tableScroll = computed(() => ({
  x: columns.value.reduce((width, column) => width + Number(column.width), 0),
}));

/** 加载与创建表单一致的产品类型名称，接口不可用时沿用原始编码。 */
async function loadDataTypeLabels(): Promise<void> {
  try {
    const response = await getDatasetTypesApi();
    if (String(response.code) === "0" && Array.isArray(response.data)) {
      dataTypeLabels.value = getDatasetTypeLabelMap(response.data, (key) =>
        t(key),
      );
    }
  } catch {
    // 全局请求层已处理错误，列表依然可用。
    dataTypeLabels.value = new Map();
  }
}

/** 复制结果仅在刷新列表时读取，重新进入页面时重新请求最新集合。 */
async function refreshDatasetList(): Promise<void> {
  try {
    await datasetStore.refresh();
  } catch {
    message.error(t("datasetManagement.error.description"));
  }
}

onMounted(() => {
  void loadDataTypeLabels();
  void refreshDatasetList();
});

/** 提交复制；网络故障保留请求标识，避免重复创建后台任务。 */
async function handleCopyDataset(record: DatasetDisplayRow): Promise<void> {
  const { id } = record;
  if (!canCopyDataset(record) || copyingDatasetIds.has(id)) return;
  const clientRequestId = copyRequestIds.get(id) ?? uuidv4();
  copyRequestIds.set(id, clientRequestId);
  copyingDatasetIds.add(id);
  try {
    const result = await copyDatasetApi(id, clientRequestId);
    // 受理或明确拒绝后，本次提交结束；下次主动复制使用新的标识。
    if (result.accepted || !result.retrySameRequest) copyRequestIds.delete(id);
    if (result.accepted) {
      message.success(t("datasetManagement.copy.accepted"));
    } else {
      message.error(result.message);
    }
  } catch {
    // 请求层已提示传输错误，保留当前标识供用户再次点击时重发。
    return;
  } finally {
    copyingDatasetIds.delete(id);
  }
}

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

/** 为列表状态选择现有标签色，失败和取消状态由局部样式展示。 */
function getStatusColor(record: DatasetDisplayRow): string | undefined {
  return statusColors[record.displayStatus];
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
      :scroll="tableScroll"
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
            :color="getStatusColor(record)"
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
              size="small"
              :disabled="!canCopyDataset(record)"
              :loading="copyingDatasetIds.has(record.id)"
              :aria-label="
                t('datasetManagement.actions.copyName', { name: record.name })
              "
              @click="handleCopyDataset(record)"
            >
              {{ t("datasetManagement.actions.copy") }}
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

.dataset-management :deep(.ant-table-tbody > tr > td) {
  padding-block: 12px;
}

.dataset-management .table-actions {
  min-height: 32px;
}

.dataset-management__status {
  margin-inline-end: 0;
  border-radius: 10px;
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
