<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { EyeOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { message, type TableColumnsType } from "ant-design-vue";
import { useI18n } from "vue-i18n";

import { useDatasetStore } from "@/stores/dataset";
import CreateDataset from "@/views/dataset-management/components/CreateDataset.vue";
import type { DatasetDisplayRow } from "@/views/dataset-management/types";
import {
  buildDatasetDisplayRows,
  filterDatasetRows,
  paginateDatasetRows,
} from "@/views/dataset-management/utils";

const DEFAULT_PAGE_SIZE = 10;

const { t } = useI18n();
const datasetStore = useDatasetStore();
const keyword = ref("");
const currentPage = ref(1);
const pageSize = ref(DEFAULT_PAGE_SIZE);

const columns = computed<TableColumnsType<DatasetDisplayRow>>(() => [
  {
    title: t("datasetManagement.columns.dataset"),
    key: "dataset",
    minWidth: 420,
  },
  // {
  //   title: t("datasetManagement.columns.version"),
  //   dataIndex: "version",
  //   key: "version",
  //   width: 120,
  // },
  {
    title: t("datasetManagement.columns.projectReference"),
    dataIndex: "projectReferenceCount",
    key: "projectReferenceCount",
    width: 120,
  },
  {
    title: t("datasetManagement.columns.samples"),
    dataIndex: "sampleCount",
    key: "sampleCount",
    width: 100,
  },
  {
    title: t("datasetManagement.columns.status"),
    dataIndex: "status",
    key: "status",
    width: 120,
  },
  // {
  //   title: t("datasetManagement.columns.detail"),
  //   key: "detail",
  //   className: "table-actions-cell",
  //   fixed: "right",
  //   width: 72,
  // },
]);

const displayRows = computed(() =>
  buildDatasetDisplayRows(datasetStore.datasets),
);
const filteredRows = computed(() =>
  filterDatasetRows(displayRows.value, keyword.value),
);
const paginatedRows = computed(() =>
  paginateDatasetRows(filteredRows.value, currentPage.value, pageSize.value),
);
const isSearching = computed(() => Boolean(keyword.value.trim()));

/** 创建成功后刷新 store 列表，使新数据立即出现在当前页面。 */
async function handleDatasetCreated(): Promise<void> {
  try {
    await datasetStore.refresh();
  } catch {
    message.error(t("datasetManagement.error.description"));
  }
}

/** 更新当前页，保持分页状态由页面统一管理。 */
function handlePageChange(page: number, nextPageSize: number): void {
  currentPage.value = page;
  pageSize.value = nextPageSize;
}

/** 格式化分页范围和总数，帮助用户确认当前查看的数据区间。 */
function formatPaginationTotal(total: number, range: [number, number]): string {
  return t("datasetManagement.paginationTotal", {
    end: range[1],
    start: range[0],
    total,
  });
}

/** 将接口状态转换为用户可读的国际化状态文案。 */
function getStatusText(status: string): string {
  return status === "enabled"
    ? t("datasetManagement.status.enabled")
    : t("datasetManagement.status.unknown");
}

watch(keyword, () => {
  // 新搜索从第一页开始，避免当前页超出筛选后的结果范围。
  currentPage.value = 1;
});

watch(
  () => filteredRows.value.length,
  (total) => {
    const lastPage = Math.max(1, Math.ceil(total / pageSize.value));

    // 数据减少时回退到最后一个有效页，避免展示空白分页。
    if (currentPage.value > lastPage) {
      currentPage.value = lastPage;
    }
  },
);
</script>

<template>
  <section class="dataset-management flex flex-column gap-16">
    <a-card :bordered="false" class="dataset-management__hero">
      <div class="flex-between gap-24">
        <div class="flex-1">
          <div class="dataset-management__eyebrow font-xs m-b-8">
            {{ t("datasetManagement.eyebrow") }}
          </div>
          <div class="flex items-center flex-wrap gap-8">
            <h1 class="dataset-management__title font-xxl">
              {{ t("datasetManagement.title") }}
            </h1>
            <a-tag color="blue">
              {{
                t("datasetManagement.recordCount", {
                  count: filteredRows.length,
                })
              }}
            </a-tag>
          </div>
          <p class="dataset-management__description font-base m-t-8 m-b-0">
            {{ t("datasetManagement.description") }}
          </p>
        </div>

        <CreateDataset @created="handleDatasetCreated" />
      </div>
    </a-card>

    <a-card :bordered="false" class="dataset-management__content">
      <div class="dataset-management__toolbar flex-between gap-16 pd-16">
        <a-input
          v-model:value="keyword"
          :placeholder="t('datasetManagement.searchPlaceholder')"
          allow-clear
          class="dataset-management__search"
        >
          <template #prefix>
            <SearchOutlined />
          </template>
        </a-input>
      </div>

      <a-table
        :columns="columns"
        :data-source="paginatedRows"
        :loading="datasetStore.status === 'loading'"
        :pagination="false"
        :scroll="{ x: 970 }"
        row-key="id"
      >
        <template #emptyText>
          <a-empty
            :description="
              t(
                isSearching
                  ? 'datasetManagement.empty.search'
                  : 'datasetManagement.empty.default',
              )
            "
          />
        </template>

        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'dataset'">
            <div class="dataset-management__dataset-name">
              {{ record.name }}
            </div>
            <div class="dataset-management__dataset-description font-xs m-t-4">
              {{ record.description || record.type }}
            </div>
          </template>

          <template v-else-if="column.key === 'projectReferenceCount'">
            {{
              t("datasetManagement.projectReferenceCount", {
                count: record.projectReferenceCount,
              })
            }}
          </template>

          <template v-else-if="column.key === 'status'">
            <a-tag :color="record.status === 'enabled' ? 'success' : 'default'">
              {{ getStatusText(record.status) }}
            </a-tag>
          </template>

          <template v-else-if="column.key === 'detail'">
            <div class="table-actions">
              <a-tooltip :title="t('datasetManagement.actions.view')">
                <a-button :aria-label="t('datasetManagement.actions.view')">
                  <template #icon><EyeOutlined /></template>
                </a-button>
              </a-tooltip>
            </div>
          </template>
        </template>
      </a-table>

      <div
        v-if="filteredRows.length > 0 && datasetStore.status !== 'loading'"
        class="dataset-management__pagination flex justify-end pd-16"
      >
        <a-pagination
          :current="currentPage"
          :page-size="pageSize"
          :show-size-changer="false"
          :show-total="formatPaginationTotal"
          :total="filteredRows.length"
          @change="handlePageChange"
        />
      </div>
    </a-card>
  </section>
</template>

<style scoped lang="less">
.dataset-management {
  min-width: 0;

  &__hero,
  &__content {
    border: 1px solid var(--dm-border-2);
  }

  &__hero :deep(.ant-card-body),
  &__content :deep(.ant-card-body) {
    padding: 0;
  }

  &__hero :deep(.ant-card-body) {
    padding: 24px;
  }

  &__eyebrow {
    color: var(--dm-primary);
    font-weight: 600;
  }

  &__title {
    margin: 0;
    color: var(--dm-text);
    line-height: 1.4;
  }

  &__description,
  &__dataset-description {
    color: var(--dm-text-3);
  }

  &__toolbar {
    border-bottom: 1px solid var(--dm-border-2);
  }

  &__search {
    width: min(384px, 100%);
  }

  &__state {
    min-height: 320px;
    padding: 32px;
  }

  &__dataset-name {
    color: var(--dm-text);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  &__dataset-description {
    overflow-wrap: anywhere;
  }

  &__pagination {
    border-top: 1px solid var(--dm-border-2);
  }
}

@media (width <=768px) {
  .dataset-management {
    &__hero .flex-between,
    &__toolbar {
      align-items: stretch;
      flex-direction: column;
    }

    &__search {
      width: 100%;
    }
  }
}
</style>
