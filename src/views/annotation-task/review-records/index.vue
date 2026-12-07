<script setup lang="ts">
import { computed, inject, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { SearchOutlined } from "@ant-design/icons-vue";
import type { DmTableColumn } from "@/components/Table/types";
import DmAppTable from "@/components/Table/index.vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

type ReviewRecordRow = {
  id: string;
  recordNo: number;
  sampleName: string;
  submitterName: string;
  reviewerName: string;
  reviewedAt: string;
  issueCount: number;
  result: "failed";
};

const { t } = useI18n();
const route = useRoute();
const keyword = ref("");
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const projectManagementEntry = computed(
  () => route.name === "project-management-task-review-records",
);
const parentPath = computed(() =>
  projectManagementEntry.value ? "/project-management" : "/task-management",
);
const parentTitle = computed(() =>
  t(
    projectManagementEntry.value
      ? "navigation.menus.projectManagement"
      : "navigation.menus.taskManagement",
  ),
);
const projectTasksPath = computed(
  () => `${parentPath.value}/${String(route.params.projectId ?? "")}/tasks`,
);
const detailPath = computed(
  () =>
    `${projectTasksPath.value}/${String(route.params.taskId ?? "")}/annotation`,
);

/** 当前设计阶段的审核问题记录；无记录任务返回空列表并由三级页置灰入口。 */
const rows = computed<ReviewRecordRow[]>(() => {
  if (String(route.params.taskId ?? "") === "project-task-no-record") return [];
  return [
    {
      id: "review-record-1",
      recordNo: 1,
      sampleName: "样本3",
      submitterName: "许安",
      reviewerName: "韩真",
      reviewedAt: "2026-08-04 18:30:26",
      issueCount: 3,
      result: "failed",
    },
    {
      id: "review-record-2",
      recordNo: 2,
      sampleName: "样本4",
      submitterName: "许安",
      reviewerName: "韩真",
      reviewedAt: "2026-08-04 16:57:57",
      issueCount: 3,
      result: "failed",
    },
  ];
});

const filteredRows = computed(() => {
  const normalizedKeyword = keyword.value.trim().toLowerCase();
  if (!normalizedKeyword) return rows.value;
  return rows.value.filter((row) =>
    row.sampleName.toLowerCase().includes(normalizedKeyword),
  );
});

const columns = computed<DmTableColumn<ReviewRecordRow>[]>(() => [
  {
    title: "记录序号",
    dataIndex: "recordNo",
    key: "id",
    width: 120,
  },
  {
    title: t("annotationTask.detail.sampleName"),
    dataIndex: "sampleName",
    key: "sampleName",
    className: "table-bold-cell",
    width: 180,
  },
  {
    title: t("annotationTask.detail.submitter"),
    dataIndex: "submitterName",
    key: "submitterName",
    width: 160,
  },
  {
    title: "审核人",
    dataIndex: "reviewerName",
    key: "reviewerName",
    width: 160,
  },
  {
    title: "审核时间",
    dataIndex: "reviewedAt",
    key: "reviewedAt",
    width: 220,
  },
  {
    title: "问题数量",
    dataIndex: "issueCount",
    key: "issueCount",
    width: 140,
  },
  {
    title: "审核结果",
    key: "result",
    width: 140,
  },
]);

setLayoutPath?.(() => [
  { path: parentPath.value, title: parentTitle.value },
  { path: projectTasksPath.value, title: t("navigation.pages.projectTasks") },
  { path: detailPath.value, title: t("navigation.pages.annotationTaskDetail") },
  { path: route.fullPath, title: t("navigation.pages.reviewRecords") },
]);
</script>

<template>
  <main class="annotation-review-records-page">
    <DmAppTable
      :table-title="t('annotationTask.detail.qualityRecords')"
      row-key="id"
      mode="client"
      :columns="columns"
      :data-source="filteredRows"
      :pagination-reset-key="keyword"
      :scroll="{ x: 980 }"
    >
      <template #bodyCell="{ column }">
        <template v-if="column.key === 'result'">
          <a-tag color="error">未通过</a-tag>
        </template>
      </template>
      <template #titleTool>
        <a-input
          v-model:value="keyword"
          allow-clear
          size="large"
          class="arr-search"
          :placeholder="t('annotationTask.detail.sampleSearchPlaceholder')"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
      </template>
      <template #emptyText>
        <a-empty :description="t('annotationTask.detail.noData')" />
      </template>
    </DmAppTable>
  </main>
</template>

<style scoped>
.annotation-review-records-page {
  min-width: 0;
  height: 100%;
  padding: 20px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.arr-search {
  width: 280px;
}
</style>
