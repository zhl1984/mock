<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import type { WorkbenchTask, WorkbenchTaskType } from "@/api/workbench";
import { formatDate } from "@/utils/format";
import { pushWorkbenchTaskRoute } from "@/views/workbench/pushTaskRoute";

const props = defineProps<{
  items: WorkbenchTask[];
}>();

const { t } = useI18n();
const router = useRouter();

/** 待办只切换全部、待标注、待审核。 */
const TODO_TABS = ["all", "annotation", "quality"] as const;
/** 前端分页大小。接口仍一次取全量，这里只切当前页签的展示。 */
const TODO_PAGE_SIZE = 5;
type TodoTab = (typeof TODO_TABS)[number];

interface TodoRowView {
  taskId: number;
  /** 任务所属项目业务编码，任务详情路径的第一段。 */
  projectCode: string;
  taskType: WorkbenchTaskType;
  title: string;
  meta: string;
  actionLabel: string;
  progressLabel: string;
  percent: number;
}

const activeTab = ref<TodoTab>("all");
const pageNo = ref(1);

const tabOptions = computed(() =>
  TODO_TABS.map((key) => ({
    key,
    label: t(`workbench.todos.tabs.${key}`),
  })),
);

/** 页签与后端任务类型的对应关系。全部页签不筛选。 */
const TAB_TASK_TYPE: Record<Exclude<TodoTab, "all">, WorkbenchTaskType> = {
  annotation: "ANNOTATION",
  quality: "QUALITY",
};

/** 把 endAt 格式化成截止日期。空值或非法时间用占位符，不直接铺原始字符串。 */
function formatDeadline(endAt: string | null): string {
  const dateText = formatDate(endAt);
  const matched = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText);
  if (!matched) return dateText;
  return t("workbench.todos.deadline", {
    year: matched[1],
    month: matched[2],
    day: matched[3],
  });
}

/** 已处理样本占比向下取整，避免未完成时提前显示 100%；总数为 0 时记为 0。 */
function toPercent(processedCount: number, sampleTotal: number): number {
  if (sampleTotal <= 0) return 0;
  return Math.floor((processedCount / sampleTotal) * 100);
}

/** 页签组件可能回传数字或其他文案，只接受本模块的三个页签。 */
function isTodoTab(key: string | number): key is TodoTab {
  return TODO_TABS.some((tab) => tab === key);
}

function handleTabChange(key: string | number) {
  if (!isTodoTab(key)) return;
  activeTab.value = key;
  // 页签各自计数，换页签后从第 1 页看起，避免停在上一页签的页码。
  pageNo.value = 1;
}

/** 分页器只接受正整数页码。 */
function handlePageChange(page: number) {
  if (!Number.isInteger(page) || page < 1) return;
  pageNo.value = page;
}

/** 分页总数沿用列表通用文案，范围由分页器按当前页计算。 */
function formatPaginationTotal(total: number, range: [number, number]) {
  return t("workbench.todos.paginationTotal", {
    start: range[0],
    end: range[1],
    total,
  });
}

/**
 * 继续标注、继续审核都进入任务管理的任务详情。
 * 详情页按任务 id 取数，项目编码只用于路径与面包屑，不额外请求。
 * 任务管理路由未注册时停留在工作台，并提示联系管理员开启菜单。
 */
function handleTodoAction(projectCode: string, taskId: number) {
  pushWorkbenchTaskRoute(router, {
    name: "task-management-task-detail",
    params: { id: projectCode, taskId: String(taskId) },
  });
}

/** 生成标注或质检行。进度用已处理数和样本总数。 */
function toRowView(item: WorkbenchTask): TodoRowView {
  const percent = toPercent(item.processedCount, item.sampleTotal);
  const actionKey = item.taskType === "ANNOTATION" ? "annotation" : "quality";
  return {
    taskId: item.taskId,
    projectCode: item.projectCode,
    taskType: item.taskType,
    title: item.taskName,
    meta: t("workbench.todos.projectMeta", {
      project: item.projectName,
      deadline: formatDeadline(item.endAt),
    }),
    actionLabel: t(`workbench.todos.actions.${actionKey}`),
    progressLabel: t("workbench.todos.progress", {
      completed: item.processedCount,
      total: item.sampleTotal,
      percent,
    }),
    percent,
  };
}

/** 全部沿用接口顺序；其他页签只留对应 taskType。 */
const filteredTodos = computed(() => {
  const taskType =
    activeTab.value === "all" ? undefined : TAB_TASK_TYPE[activeTab.value];
  const source = taskType
    ? props.items.filter((item) => item.taskType === taskType)
    : props.items;
  return source.map(toRowView);
});

/** 当前页签超过 5 条才分页，5 条及以内整页展示。 */
const showPagination = computed(
  () => filteredTodos.value.length > TODO_PAGE_SIZE,
);

/** 只渲染当前页。页码超出时由 watch 收回，这里仍按页码切片。 */
const visibleTodos = computed(() => {
  const start = (pageNo.value - 1) * TODO_PAGE_SIZE;
  return filteredTodos.value.slice(start, start + TODO_PAGE_SIZE);
});

// 刷新后条数变少时，停在已不存在的页会看到空白列表。
watch(
  () => filteredTodos.value.length,
  (total) => {
    const maxPage = Math.max(1, Math.ceil(total / TODO_PAGE_SIZE));
    if (pageNo.value > maxPage) pageNo.value = maxPage;
  },
);
</script>

<template>
  <div class="workbench-todos">
    <a-tabs class="wt-tabs" :active-key="activeTab" @change="handleTabChange">
      <a-tab-pane v-for="tab in tabOptions" :key="tab.key" :tab="tab.label" />
    </a-tabs>
    <div v-if="!visibleTodos.length" class="wt-empty">
      <a-empty :description="$t('workbench.todos.empty')" />
    </div>
    <ul v-else class="wt-list">
      <li v-for="item in visibleTodos" :key="item.taskId" class="wt-row">
        <div class="wt-main">
          <span class="wt-title font-md">{{ item.title }}</span>
          <p class="wt-meta font-base">{{ item.meta }}</p>
        </div>
        <div class="wt-side">
          <span class="wt-progress-text font-base">{{
            item.progressLabel
          }}</span>
          <a-progress :percent="item.percent" :show-info="false" size="small" />
        </div>
        <a-button
          class="option-btn"
          type="primary"
          ghost
          @click="handleTodoAction(item.projectCode, item.taskId)"
        >
          {{ item.actionLabel }}
        </a-button>
      </li>
    </ul>
    <div v-if="showPagination" class="wt-pagination flex justify-end">
      <a-pagination
        :current="pageNo"
        :page-size="TODO_PAGE_SIZE"
        :total="filteredTodos.length"
        :show-size-changer="false"
        :show-total="formatPaginationTotal"
        @change="handlePageChange"
      />
    </div>
  </div>
</template>

<style scoped lang="less">
.workbench-todos {
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.wt-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
  padding: 0 24px;
}

.wt-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}

/* 空列表在页签下方的卡片区域内水平、垂直居中。 */
.wt-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 160px;
  padding: 32px 24px;
}

.wt-empty :deep(.ant-empty) {
  margin-inline: 0;
}

.wt-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.wt-pagination {
  padding: 12px 24px 16px;
  border-top: 1px solid var(--dm-border-2);
}

.wt-row {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 18px 24px;
}

.wt-row:not(:last-child) {
  border-bottom: 1px solid var(--dm-border-2);
}

.wt-main {
  flex: 1;
  min-width: 0;
}

.wt-title {
  display: block;
  overflow: hidden;
  color: var(--dm-text);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wt-meta {
  margin: 6px 0 0;
  color: var(--dm-text-3);
}

.wt-side {
  width: 200px;
  flex: 0 0 200px;
}

.wt-progress-text {
  display: block;
  margin-bottom: 6px;
  color: var(--dm-text-2);
}

.option-btn {
  width: 100px;
  height: 36px;
}

@media (max-width: 720px) {
  .wt-row {
    flex-wrap: wrap;
  }

  .wt-side {
    width: 100%;
    flex-basis: 100%;
  }
}
</style>
