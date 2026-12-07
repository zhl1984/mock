<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import {
  copyDatasetReference,
  createDatasetIdentity,
  deleteLocalDataset,
} from "@/api/dataset-catalog";
import { useUserStore } from "@/stores/user";
import { Modal, message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import { useDatasetStore } from "@/stores/dataset";
import { getSearchScenes } from "@/api/semantic-search";
import type { DatasetDisplayRow } from "@/views/dataset-management/types";
import {
  buildDatasetDisplayRows,
  filterDatasetRows,
} from "@/views/dataset-management/utils";

const { t } = useI18n();
const router = useRouter();
const datasetStore = useDatasetStore();
const keyword = ref("");
const copyingId = ref<number>();
const initialLoading = ref(true);
const user = useUserStore();
const scenes = ref<Awaited<ReturnType<typeof getSearchScenes>>>([]);
/** 仅在页面派生展示字段，不修改API返回的原模型。 */
const searchRows = computed(() => {
  const rows = new Map<number, { scenes: string; vectors: string }>();
  // 目录返回即可使用其真实计数，不等待额外的场景配置请求。
  for (const item of datasetStore.datasets) {
    if (item.dataSource !== "search") continue;
    rows.set(item.id, {
      scenes:
        item.sceneIds
          ?.map((id) => scenes.value.find((scene) => scene.id === id)?.name)
          .filter(Boolean)
          .join("、") || "-",
      vectors: `${item.vectorCount ?? 0} / ${item.itemCount}`,
    });
  }
  for (const record of datasetStore.importDesignRecords) {
    if (rows.has(record.dataset.id)) continue;
    rows.set(record.dataset.id, {
      scenes:
        record.sceneIds
          .map((id) => scenes.value.find((scene) => scene.id === id)?.name)
          .filter(Boolean)
          .join("、") || "-",
      vectors:
        record.type === "image" || record.type === "video"
          ? t("datasetImport.notGenerated")
          : "-",
    });
  }
  for (const copy of datasetStore.referenceCopies ?? []) {
    const settings = copy.search ?? copy.importDesign;
    if (!settings) continue;
    rows.set(copy.dataset.id, {
      scenes:
        settings.sceneIds
          .map((id) => scenes.value.find((scene) => scene.id === id)?.name)
          .filter(Boolean)
          .join("、") || "-",
      vectors: copy.search
        ? `${copy.search.vectorIds.length} / ${copy.search.imported}`
        : copy.importDesign?.type === "image" ||
            copy.importDesign?.type === "video"
          ? t("datasetImport.notGenerated")
          : "-",
    });
  }
  return rows;
});
onMounted(() => {
  // Hold the first table render until both the shared load and the entry refresh settle.
  void Promise.allSettled([
    datasetStore.initialize(),
    datasetStore.refreshSearchDatasets(),
  ]).then(() => {
    initialLoading.value = false;
  });
  void getSearchScenes()
    .then((rows) => {
      scenes.value = rows;
    })
    .catch(() => message.error(t("semanticSearch.loadFailed")));
});
const displayRows = computed(() =>
  initialLoading.value ? [] : buildDatasetDisplayRows(datasetStore.datasets),
);
const filteredRows = computed(() =>
  filterDatasetRows(displayRows.value, keyword.value),
);
/** 同类历史视频使用同一筛选项，其他类型继续按原编码筛选。 */
const dataTypeFilterOptions = computed(() => [
  ...new Map(
    displayRows.value.map((row) => [
      row.dataTypeFilter,
      { value: row.dataTypeFilter, label: row.dataTypeDisplay },
    ]),
  ).values(),
]);
/** 状态筛选项：设计稿状态全集，实际命中的状态由后端数据决定。 */
const DATASET_STATUS_FILTER_KEYS = [
  "pending",
  "cancelled",
  "uploading",
  "checking",
  "processing",
  "ready",
  "upload_failed",
  "process_failed",
] as const;

/** 状态展示文案到标签颜色的映射，与设计稿语义配色一致。 */
const STATUS_TAG_COLORS: Record<string, string> = {
  ["待上传"]: "default",
  ["已取消"]: "default",
  ["上传中"]: "processing",
  ["校验中"]: "processing",
  ["处理中"]: "processing",
  ["已就绪"]: "success",
  ["上传失败"]: "error",
  ["处理失败"]: "error",
};

const statusFilterOptions = computed(() =>
  DATASET_STATUS_FILTER_KEYS.map((key) => {
    const label = t(`datasetManagement.datasetStatus.${key}`);
    return { label, value: label };
  }),
);

const columns = computed<DmTableColumn<DatasetDisplayRow>[]>(() => [
  {
    title: t("datasetManagement.columns.datasetId"),
    dataIndex: "id",
    customRender: ({ record }) => record.datasetIdDisplay,
    key: "datasetId",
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
    dataIndex: "dataTypeFilter",
    customRender: ({ record }) => record.dataTypeDisplay,
    key: "dataType",
    width: 140,
    dmFilter: { type: "enum", options: dataTypeFilterOptions.value },
  },
  {
    title: t("datasetManagement.columns.samples"),
    dataIndex: "itemCountDisplay",
    key: "samples",
    width: 120,
  },
  {
    title: t("datasetManagement.columns.status"),
    dataIndex: "statusDisplay",
    key: "status",
    width: 120,
    dmFilter: { type: "enum", options: statusFilterOptions.value },
  },
  { title: t("semanticSearch.scenes"), key: "searchScenes", width: 180 },
  { title: t("semanticSearch.vector"), key: "searchVectors", width: 180 },
  {
    title: t("datasetManagement.columns.createdBy"),
    dataIndex: "createdBy",
    customRender: ({ record }) => record.createdByDisplay,
    key: "createdBy",
    width: 140,
  },
  {
    title: t("datasetManagement.columns.createdAt"),
    dataIndex: "createdAt",
    customRender: ({ record }) => record.createdAtDisplay,
    key: "createdAt",
    width: 190,
  },
  {
    title: t("datasetManagement.columns.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 240,
    fixed: "right",
  },
]);

/** 查看入口按设计稿在失败状态（上传失败/处理失败）下禁用。 */
function isViewDisabled(record: DatasetDisplayRow): boolean {
  return record.status === "FAILED";
}

/** 删除入口按设计稿在校验中、处理中、已就绪状态下禁用；当前对应后端 SUCCESS。 */
function isDeleteDisabled(record: DatasetDisplayRow): boolean {
  return (
    record.projectReferenceCount > 0 ||
    (record.dataSource === "search" && record.status === "SUCCESS")
  );
}

/** 仅已就绪记录可复制，期间禁用所有复制入口以阻止重复请求。 */
function isCopyDisabled(record: DatasetDisplayRow): boolean {
  return record.status !== "SUCCESS" || copyingId.value !== undefined;
}

/** 点击时冻结身份，API只保存样本URL引用；失败保留原记录供重试。 */
async function handleCopyDataset(record: DatasetDisplayRow): Promise<void> {
  if (isCopyDisabled(record)) return;
  const identity = createDatasetIdentity(
    user.user?.userName || user.user?.loginName || null,
  );
  copyingId.value = record.id;
  try {
    await copyDatasetReference(record, identity, {
      importDesign:
        record.dataSource === "search"
          ? undefined
          : datasetStore.importDesignRecords.find(
              (entry) => entry.dataset.id === record.id,
            ),
    });
    await datasetStore.refreshCatalog();
    message.success(t("datasetManagement.copy.success"));
  } catch (error) {
    message.error(
      error instanceof Error
        ? error.message
        : t("datasetManagement.copy.failed"),
    );
  } finally {
    copyingId.value = undefined;
  }
}

/** 确认后保存本地删除状态，并刷新当前目录。 */
function handleDeleteDataset(record: DatasetDisplayRow): void {
  Modal.confirm({
    title: t("datasetManagement.deleteConfirm.title"),
    content: t("datasetManagement.deleteConfirm.content", {
      name: record.name,
    }),
    okText: t("datasetManagement.deleteConfirm.confirm"),
    cancelText: t("common.cancel"),
    okButtonProps: { danger: true },
    centered: true,
    onOk: async () => {
      if (record.dataSource === "search") {
        message.warning(t("datasetManagement.feedback.actionUnavailable"));
        return;
      }
      try {
        await deleteLocalDataset(record);
        await datasetStore.refreshCatalog();
        message.success(t("datasetManagement.feedback.deleteSuccess"));
      } catch {
        message.error(t("datasetManagement.feedback.deleteFailed"));
        throw new Error(t("datasetManagement.feedback.deleteFailed"));
      }
    },
  });
}

/** 跳转到数据集详情页，由详情页展示基本信息与样本图库。 */
function handleViewDataset(record: DatasetDisplayRow): void {
  void router.push({ name: "dataset-detail", params: { id: record.id } });
}

/** 跳转新建数据集二级页面。 */
function goCreate(): void {
  void router.push({ name: "dataset-management-create" });
}

/** 重试目录读取，失败时继续显示列表内的状态。 */
function handleReload(): void {
  void datasetStore.refreshSearchDatasets().catch(() => undefined);
}
</script>
<template>
  <section class="dataset-management management-list-card">
    <DmAppTable
      :table-title="t('datasetManagement.title')"
      :columns="columns"
      :data-source="filteredRows"
      :pagination-reset-key="keyword"
      :loading="initialLoading"
      row-key="id"
      :scroll="{ x: 1690 }"
    >
      <template #titleTool>
        <a-button
          v-if="!initialLoading && datasetStore.searchStatus === 'failed'"
          type="link"
          danger
          @click="handleReload"
        >
          {{ t("datasetManagement.error.searchFailed") }} ·
          {{ t("common.mockReload") }}
        </a-button>
        <a-input
          v-model:value="keyword"
          :placeholder="t('datasetManagement.searchPlaceholder')"
          size="large"
          allow-clear
          class="dataset-management__search management-list-search"
          ><template #prefix> <SearchOutlined /> </template
        ></a-input>
        <a-button type="primary" size="large" @click="goCreate"
          ><template #icon> <PlusOutlined /> </template
          >{{ t("datasetManagement.actions.create") }}</a-button
        >
      </template>
      <template #emptyText
        ><a-empty
          v-if="!initialLoading"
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
        ><template v-else-if="column.key === 'status'">
          <a-tag :color="STATUS_TAG_COLORS[record.statusDisplay]">{{
            record.statusDisplay
          }}</a-tag> </template
        ><template v-else-if="column.key === 'searchScenes'">{{
          searchRows.get(record.id)?.scenes || "-"
        }}</template
        ><template v-else-if="column.key === 'searchVectors'">{{
          searchRows.get(record.id)?.vectors || "-"
        }}</template
        ><template v-else-if="column.key === 'actions'">
          <div class="table-actions">
            <a-button
              type="link"
              size="small"
              :disabled="isViewDisabled(record)"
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
              :disabled="isCopyDisabled(record)"
              :loading="copyingId === record.id"
              :aria-label="
                t('datasetManagement.actions.copyName', { name: record.name })
              "
              @click="handleCopyDataset(record)"
              >{{ t("datasetManagement.actions.copy") }}</a-button
            >
            <a-button
              type="link"
              size="small"
              danger
              :disabled="isDeleteDisabled(record)"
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

.dataset-management__dataset-name {
  color: var(--dm-text);
  font-weight: 600;
  overflow-wrap: anywhere;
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
