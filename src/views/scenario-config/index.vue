<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { TableColumnsType } from "ant-design-vue";
import {
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { useScenarioStore } from "@/stores/scenario";
import type { Scenario } from "@/api/scenario";

const { t } = useI18n();
const store = useScenarioStore();
const keyword = ref("");
const currentPage = ref(1);
const pageSize = 10;
const filteredScenarios = computed<Scenario[]>(() => {
  const value = keyword.value.trim().toLowerCase();
  // 无搜索条件时返回列表快照，避免表格内部操作影响 store 中的顺序。
  if (!value) return [...store.scenarios];
  return store.scenarios.filter((scenario) =>
    [scenario.name, scenario.labelingType, scenario.description]
      .join(" ")
      .toLowerCase()
      .includes(value),
  );
});
const scenarios = computed(() => {
  const start = (currentPage.value - 1) * pageSize;
  return filteredScenarios.value.slice(start, start + pageSize);
});
const columns = computed<TableColumnsType<Scenario>>(() => [
  {
    title: t("scenarioConfig.table.name"),
    dataIndex: "name",
    key: "name",
    width: 280,
  },
  {
    title: t("scenarioConfig.table.labelingType"),
    dataIndex: "labelingType",
    key: "labelingType",
  },
  { title: t("scenarioConfig.table.labels"), key: "labels" },
  { title: t("scenarioConfig.table.qualityPlan"), key: "qualityPlan" },
  { title: t("scenarioConfig.table.projects"), key: "projects" },
  {
    title: t("scenarioConfig.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 188,
  },
]);

/** Formats related names for compact table display. */
function formatNames(items: readonly { name: string }[]): string {
  return (
    items.map((item) => item.name).join(", ") ||
    t("scenarioConfig.empty.related")
  );
}

/** Resets pagination after the visible search criteria changes. */
function handleSearchInput(): void {
  currentPage.value = 1;
}

/** Changes the local page while retaining the current search keyword. */
function handlePageChange(page: number): void {
  currentPage.value = page;
}
</script>

<template>
  <main class="scenario-config-page">
    <a-card class="scp-summary" :bordered="false">
      <div class="scp-summary-content flex-between gap-24">
        <div>
          <div class="scp-category">{{ t("scenarioConfig.category") }}</div>
          <h1 class="scp-title">{{ t("scenarioConfig.title") }}</h1>
          <p class="scp-description">{{ t("scenarioConfig.description") }}</p>
        </div>
        <a-button type="primary">
          <template #icon><PlusOutlined /></template>
          {{ t("scenarioConfig.actions.create") }}
        </a-button>
      </div>
    </a-card>

    <a-card class="scp-data m-t-16" :bordered="false">
      <a-input
        v-model:value="keyword"
        class="scp-search m-b-12"
        :placeholder="t('scenarioConfig.searchPlaceholder')"
        allow-clear
        @input="handleSearchInput"
      >
        <template #prefix><SearchOutlined /></template>
      </a-input>

      <a-table
        :columns="columns"
        :data-source="scenarios"
        :pagination="false"
        :loading="store.status === 'loading'"
        :scroll="{ x: 1120 }"
        row-key="id"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <strong class="scp-name">{{ record.name }}</strong>
            <span class="scp-row-description">{{ record.description }}</span>
          </template>
          <template v-else-if="column.key === 'labels'">{{
            formatNames(record.labelList)
          }}</template>
          <template v-else-if="column.key === 'qualityPlan'">{{
            t("scenarioConfig.qualityPlan", { id: record.qualityId })
          }}</template>
          <template v-else-if="column.key === 'projects'">{{
            formatNames(record.projectList)
          }}</template>
          <template v-else-if="column.key === 'actions'">
            <div class="table-actions">
              <a-tooltip :title="t('scenarioConfig.actions.view')">
                <a-button :aria-label="t('scenarioConfig.actions.view')">
                  <template #icon><EyeOutlined /></template>
                </a-button>
              </a-tooltip>
              <a-tooltip :title="t('scenarioConfig.actions.edit')">
                <a-button :aria-label="t('scenarioConfig.actions.edit')">
                  <template #icon><EditOutlined /></template>
                </a-button>
              </a-tooltip>
              <a-tooltip :title="t('scenarioConfig.actions.copy')">
                <a-button :aria-label="t('scenarioConfig.actions.copy')">
                  <template #icon><CopyOutlined /></template>
                </a-button>
              </a-tooltip>
              <a-tooltip :title="t('scenarioConfig.actions.delete')">
                <a-button
                  danger
                  :aria-label="t('scenarioConfig.actions.delete')"
                >
                  <template #icon><DeleteOutlined /></template>
                </a-button>
              </a-tooltip>
            </div>
          </template>
        </template>
        <template #emptyText>
          <a-empty :description="t('scenarioConfig.empty.default')" />
        </template>
      </a-table>

      <div class="scp-pagination flex justify-end pd-16">
        <span>{{
          t("scenarioConfig.pagination", {
            start: scenarios.length > 0 ? (currentPage - 1) * pageSize + 1 : 0,
            end: (currentPage - 1) * pageSize + scenarios.length,
            total: filteredScenarios.length,
          })
        }}</span>
        <a-pagination
          :current="currentPage"
          :page-size="pageSize"
          :total="filteredScenarios.length"
          :show-size-changer="false"
          @change="handlePageChange"
        />
      </div>
    </a-card>
  </main>
</template>

<style scoped lang="less">
.scenario-config-page {
  min-height: 100%;
  color: var(--dm-text);
}
.scp-summary,
.scp-data {
  background: var(--dm-bg-container);
}
.scp-summary-content {
  align-items: center;
}
.scp-category {
  margin-bottom: 8px;
  color: var(--dm-primary);
  font-size: 0.12rem;
  font-weight: 600;
}
.scp-title {
  margin: 0;
  color: var(--dm-text);
  font-size: 0.28rem;
  line-height: 1.35;
}
.scp-description,
.scp-row-description {
  color: var(--dm-text-3);
}
.scp-description {
  margin: 8px 0 0;
}
.scp-search {
  width: min(5.2rem, 100%);
}
.scp-name,
.scp-row-description {
  display: block;
}
.scp-name {
  color: var(--dm-text);
}
.scp-row-description {
  margin-top: 4px;
  line-height: 1.5;
}
.scp-pagination {
  align-items: center;
  gap: 20px;
  border-top: 1px solid var(--dm-border-2);
  color: var(--dm-text-2);
}
@media (width <= 48rem) {
  .scp-summary-content {
    align-items: stretch;
    flex-direction: column;
  }
  .scp-summary-content :deep(.ant-btn) {
    width: 100%;
  }
}
</style>
