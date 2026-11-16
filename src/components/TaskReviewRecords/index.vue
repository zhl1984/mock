<script setup lang="ts">
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { SearchOutlined } from "@ant-design/icons-vue";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import { TABLE_PAGE_SIZE } from "@/constants/table";
import { formatDateTime } from "@/utils/format";
import { getTaskReviewRecordsApi } from "@/api/task";
import type { TaskReviewRecord, TaskReviewRecordResult } from "@/api/task";

const props = defineProps<{ taskId?: string }>();

const { t } = useI18n();

// 记录列表为服务端分页：搜索与翻页均触发重新查询，结果整体替换（shallowRef）。
const records = shallowRef<TaskReviewRecord[]>([]);
const loading = ref(false);
const keyword = ref("");
const recordPagination = reactive({
  current: 1,
  pageSize: TABLE_PAGE_SIZE,
  total: 0,
});
const tablePagination = computed(() => ({ ...recordPagination }));
// 过期响应序号：任务切换或连续翻页时丢弃旧请求结果。
let recordRequestSeq = 0;

/** 审核结果标签映射：通过绿/未通过红，与平台状态标签样式保持一致。 */
const RESULT_TAGS: Record<
  TaskReviewRecordResult,
  { tagClass: string; labelKey: string }
> = {
  passed: {
    tagClass: "dm-tag-3",
    labelKey: "taskManagement.taskReviewRecords.resultPassed",
  },
  rejected: {
    tagClass: "dm-tag-4",
    labelKey: "taskManagement.taskReviewRecords.resultRejected",
  },
};

/** 读取审核结果对应的标签样式与文案键；表格 bodyCell 槽位的 record 无类型，收敛到具名函数按业务枚举索引。 */
function getResultTag(result: TaskReviewRecordResult) {
  return RESULT_TAGS[result];
}

const columns = computed<DmTableColumn<TaskReviewRecord>[]>(() => [
  {
    title: t("taskManagement.taskReviewRecords.columns.recordNo"),
    dataIndex: "recordNo",
    key: "recordNo",
    width: 96,
  },
  {
    title: t("taskManagement.taskReviewRecords.columns.sampleName"),
    dataIndex: "itemName",
    key: "itemName",
    className: "font-bold",
    width: 200,
  },
  {
    title: t("taskManagement.taskReviewRecords.columns.submitter"),
    dataIndex: "submitterName",
    key: "submitterName",
    width: 140,
    // 姓名缺失时用「-」占位。
    customRender: ({ record }) => record.submitterName ?? DEFAULT_EMPTY_TEXT,
  },
  {
    title: t("taskManagement.taskReviewRecords.columns.reviewer"),
    dataIndex: "operatorName",
    key: "operatorName",
    width: 140,
    customRender: ({ record }) => record.operatorName ?? DEFAULT_EMPTY_TEXT,
  },
  {
    title: t("taskManagement.taskReviewRecords.columns.reviewedAt"),
    dataIndex: "createdAt",
    key: "createdAt",
    width: 200,
    customRender: ({ record }) => formatDateTime(record.createdAt),
  },
  {
    title: t("taskManagement.taskReviewRecords.columns.issueCount"),
    dataIndex: "issueCount",
    key: "issueCount",
    width: 120,
  },
  {
    title: t("taskManagement.taskReviewRecords.columns.result"),
    key: "result",
    width: 120,
  },
]);

/** 按当前分页与样本名称关键词加载审核记录；过期响应直接丢弃。 */
async function loadRecords() {
  if (!props.taskId) return;
  const requestSeq = ++recordRequestSeq;
  loading.value = true;
  try {
    const result = await getTaskReviewRecordsApi(props.taskId, {
      pageNo: recordPagination.current,
      pageSize: recordPagination.pageSize,
      ...(keyword.value.trim() ? { sampleName: keyword.value.trim() } : {}),
    });
    if (requestSeq === recordRequestSeq) {
      records.value = result.list;
      recordPagination.total = result.total;
    }
  } catch (error) {
    // 失败时清空当前页数据并提示；错误消息优先使用业务层返回。
    if (requestSeq === recordRequestSeq) {
      records.value = [];
      recordPagination.total = 0;
      message.error(
        error instanceof Error
          ? error.message
          : t("taskManagement.taskReviewRecords.loadFailed"),
      );
    }
  } finally {
    if (requestSeq === recordRequestSeq) {
      loading.value = false;
    }
  }
}

/** 响应表格分页变化：翻页或调整每页条数后按服务端分页重新查询。 */
function handleQuery(query: DmTableQuery): void {
  recordPagination.current =
    query.pagination.current ?? recordPagination.current;
  recordPagination.pageSize =
    query.pagination.pageSize ?? recordPagination.pageSize;
  void loadRecords();
}

/** 样本名称搜索（回车或清除触发）：回到第一页重新查询。 */
function handleSearch(): void {
  recordPagination.current = 1;
  void loadRecords();
}

// 同一组件切换任务时复位筛选与分页并重新加载。
watch(
  () => props.taskId,
  (nextTaskId, previousTaskId) => {
    if (nextTaskId && nextTaskId !== previousTaskId) {
      keyword.value = "";
      recordPagination.current = 1;
      void loadRecords();
    }
  },
);

onMounted(() => {
  void loadRecords();
});
</script>

<template>
  <main class="task-review-records">
    <a-card :bordered="false" class="trr-card">
      <!-- 服务端分页由 DmAppTable service 模式托管；字段管理器按钮为表格自带能力。 -->
      <DmAppTable
        row-key="operationLogId"
        :table-title="t('taskManagement.taskReviewRecords.title')"
        :columns="columns"
        :data-source="records"
        mode="service"
        :loading="loading"
        :pagination="tablePagination"
        :scroll="{ x: 1020 }"
        @filter="handleQuery"
      >
        <template #titleTool>
          <DmInput
            v-model:value="keyword"
            class="trr-search"
            size="large"
            :placeholder="
              t('taskManagement.taskReviewRecords.searchPlaceholder')
            "
            allow-clear
            @clear="handleSearch"
            @press-enter="handleSearch"
          >
            <template #prefix><SearchOutlined /></template>
          </DmInput>
        </template>
        <template #bodyCell="{ column, record }">
          <!-- 样本名称按设计稿使用主色文字，点击行为待后续接入工作台跳转。 -->
          <span v-if="column.key === 'itemName'" class="trr-sample-name">{{
            record.itemName
          }}</span>
          <a-tag
            v-else-if="column.key === 'result'"
            :class="getResultTag(record.result).tagClass"
          >
            {{ t(getResultTag(record.result).labelKey) }}
          </a-tag>
        </template>
        <template #emptyText>
          <a-empty :description="t('components.table.empty')" />
        </template>
      </DmAppTable>
    </a-card>
  </main>
</template>

<style scoped lang="less">
.task-review-records {
  min-width: 0;
  height: 100%;
}
.trr-card {
  height: 100%;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.trr-card > :deep(.ant-card-body) {
  height: 100%;
  padding: 20px;
}
.trr-search {
  width: 280px;
}
// 样本名称按设计稿展示为主色文字。
.trr-sample-name {
  color: var(--dm-primary);
}
</style>
