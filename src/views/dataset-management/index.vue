<script setup lang="ts">
import { ensureDatasetMetadata } from "@/api/semantic-search";
import DatasetSearchSettings from "./components/DatasetSearchSettings.vue";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { computed, onMounted, ref } from "vue";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { Modal, message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import { useDatasetStore } from "@/stores/dataset";
import type { DatasetDisplayRow } from "@/views/dataset-management/types";
import {
  buildDatasetDisplayRows,
  filterDatasetRows,
} from "@/views/dataset-management/utils";

const { t } = useI18n();
const router = useRouter();
const datasetStore = useDatasetStore();
const keyword = ref("");
const searchStore = useSemanticSearchStore();
const settingsId = ref<number>();
const searchRows = computed(
  () =>
    new Map(
      searchStore.datasets.map((item) => [
        item.id,
        {
          scenes:
            item.sceneIds
              .map(
                (id) =>
                  searchStore.scenes.find((scene) => scene.id === id)?.name,
              )
              .filter(Boolean)
              .join("、") || "-",
          vectors: `${item.vectorIds.length} / ${item.imported}`,
        },
      ]),
    ),
);
/** 对真实数据集仅附加检索元数据，源数据与上传接口不变。 */
async function openSettings(record: DatasetDisplayRow) {
  try {
    await ensureDatasetMetadata(record);
    await searchStore.refresh();
    settingsId.value = record.id;
  } catch {
    message.error(t("semanticSearch.failed"));
  }
}
onMounted(() => {
  void searchStore
    .refresh()
    .catch(() => message.error(t("semanticSearch.loadFailed")));
});
const displayRows = computed(() =>
  buildDatasetDisplayRows(datasetStore.datasets),
);
const filteredRows = computed(() =>
  filterDatasetRows(displayRows.value, keyword.value),
);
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
    // 数据类型筛选选项由表格在 client 模式下按当前数据自动收集。
    dmFilter: { type: "enum" },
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
    title: t("datasetManagement.columns.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 220,
  },
]);

/** 查看入口按设计稿在失败状态（上传失败/处理失败）下禁用。 */
function isViewDisabled(record: DatasetDisplayRow): boolean {
  return record.status === "FAILED";
}

/** 删除入口按设计稿在校验中、处理中、已就绪状态下禁用；当前对应后端 SUCCESS。 */
function isDeleteDisabled(record: DatasetDisplayRow): boolean {
  return record.status === "SUCCESS";
}

/** 删除数据集；后端暂未提供删除接口，二次确认后明确提示。 */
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
      // TODO: 后端暂未提供数据集删除接口，接口就绪后在此调用并刷新列表。
      message.warning(t("datasetManagement.feedback.actionUnavailable"));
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
</script>
<template>
  <section class="dataset-management management-list-card">
    <DmAppTable
      :table-title="t('datasetManagement.title')"
      :columns="columns"
      :data-source="filteredRows"
      :loading="datasetStore.status === 'loading'"
      row-key="id"
    >
      <template #titleTool>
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
            <a-button type="link" size="small" @click="openSettings(record)">{{
              t("semanticSearch.manage")
            }}</a-button>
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
              danger
              size="small"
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
    <a-modal
      :open="settingsId !== undefined"
      :title="t('semanticSearch.datasetSettings')"
      :footer="null"
      centered
      @cancel="settingsId = undefined"
      ><DatasetSearchSettings
        v-if="settingsId"
        :key="settingsId"
        :dataset-id="settingsId"
    /></a-modal>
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
