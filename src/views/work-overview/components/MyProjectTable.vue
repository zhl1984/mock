<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import DmAppTable from "@/components/Table/index.vue";
import type { DmFilterOption, DmTableColumn } from "@/components/Table/types";
import {
  PROJECT_TYPE_CATEGORIES,
  type ProjectTypeCategoryKey,
} from "@/views/project-management/project-type-options";

type MyProjectRow = {
  id: string;
  projectCode: string;
  projectName: string;
  projectType: ProjectTypeCategoryKey;
  unclaimedSamples: number;
  claimedSamples: number;
  processedSamples: number;
};

const { t } = useI18n();
const router = useRouter();

// 只保留进行中的参与项目，用于验证类型筛选、分页与进入项目操作。
const mockRows: MyProjectRow[] = [
  {
    id: "work-project-1",
    projectCode: "PJ202609220001",
    projectName: "医学影像项目",
    projectType: "image",
    unclaimedSamples: 168,
    claimedSamples: 432,
    processedSamples: 600,
  },
  {
    id: "work-project-2",
    projectCode: "PJ202609220002",
    projectName: "城市点云项目",
    projectType: "point-cloud",
    unclaimedSamples: 120,
    claimedSamples: 240,
    processedSamples: 500,
  },
  {
    id: "work-project-3",
    projectCode: "PJ202609220003",
    projectName: "客服文本项目",
    projectType: "text",
    unclaimedSamples: 520,
    claimedSamples: 680,
    processedSamples: 1200,
  },
];

const projectTypeOptions: DmFilterOption[] = PROJECT_TYPE_CATEGORIES.map(
  (category) => ({ label: category.label, value: category.value }),
);

/** 返回项目一级类型的当前展示名称。 */
function getProjectTypeText(projectType: ProjectTypeCategoryKey): string {
  return (
    PROJECT_TYPE_CATEGORIES.find((category) => category.value === projectType)
      ?.label ?? projectType
  );
}

/** 进入当前项目的任务二级页面。 */
function handleEnterProject(row: MyProjectRow): void {
  void router.push({
    name: "project-tasks",
    params: { id: row.projectCode },
  });
}

const columns = computed<DmTableColumn<MyProjectRow>[]>(() => [
  {
    title: t("workOverview.projects.table.projectName"),
    dataIndex: "projectName",
    key: "projectName",
    className: "table-bold-cell",
    fixed: "left",
  },
  {
    title: t("workOverview.projects.table.type"),
    dataIndex: "projectType",
    key: "projectType",
    dmFilter: { type: "enum", options: projectTypeOptions },
  },
  {
    title: t("workOverview.projects.table.unclaimedSamples"),
    dataIndex: "unclaimedSamples",
    key: "unclaimedSamples",
    align: "right",
  },
  {
    title: t("workOverview.projects.table.claimedSamples"),
    dataIndex: "claimedSamples",
    key: "claimedSamples",
    align: "right",
  },
  {
    title: t("workOverview.projects.table.processedSamples"),
    dataIndex: "processedSamples",
    key: "processedSamples",
    align: "right",
  },
  {
    title: t("workOverview.projects.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 120,
  },
]);

const pagination = computed(() => ({
  current: 1,
  pageSize: 10,
  total: mockRows.length,
  showSizeChanger: true,
  pageSizeOptions: ["10", "20", "50"],
  showTotal: (total: number, range: [number, number]) =>
    t("workOverview.projects.paginationTotal", {
      start: range[0],
      end: range[1],
      total,
    }),
}));
</script>

<template>
  <section class="my-project-table" aria-labelledby="my-project-title">
    <div class="mpt-heading">
      <h2 id="my-project-title">{{ $t("workOverview.projects.title") }}</h2>
      <span>{{ $t("workOverview.projects.description") }}</span>
    </div>
    <a-card :bordered="false" class="mpt-card">
      <DmAppTable
        row-key="id"
        :table-title="false"
        :columns="columns"
        :data-source="mockRows"
        mode="client"
        :pagination="pagination"
        :column-manager="false"
        table-layout="auto"
        :scroll="{ x: 'max-content' }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'projectType'">
            {{ getProjectTypeText(record.projectType) }}
          </template>
          <template v-else-if="column.key === 'actions'">
            <div class="table-actions">
              <a-button type="link" @click="handleEnterProject(record)">
                {{ $t("workOverview.projects.actions.enterProject") }}
              </a-button>
            </div>
          </template>
        </template>
        <template #emptyText>
          <a-empty :description="$t('workOverview.projects.empty')" />
        </template>
      </DmAppTable>
    </a-card>
  </section>
</template>

<style scoped lang="less">
.my-project-table {
  box-sizing: border-box;
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  padding: 22px 24px 24px;
}

.mpt-heading {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
}

.mpt-heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}

.mpt-heading span {
  color: var(--dm-text-3);
  font-size: 12px;
}

.mpt-card {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  overflow: hidden;
  border: 0;
  border-radius: 8px;
  box-shadow: none;
}

.mpt-card :deep(.ant-card-body) {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
  padding: 20px;
}

.mpt-card :deep(.ant-table-cell) {
  white-space: nowrap;
}

@media (max-width: 560px) {
  .my-project-table {
    padding-inline: 16px;
  }
}
</style>
