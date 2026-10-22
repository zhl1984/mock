<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { WorkbenchTask, WorkbenchTaskType } from "@/api/workbench";
import { formatDate } from "@/utils/format";

const props = defineProps<{
  items: WorkbenchTask[];
}>();

const { t } = useI18n();

/** 待办只切换全部、待标注、待审核。 */
const TODO_TABS = ["all", "annotation", "quality"] as const;
type TodoTab = (typeof TODO_TABS)[number];

interface TodoRowView {
  taskId: number;
  title: string;
  meta: string;
  actionLabel: string;
  progressLabel: string;
  percent: number;
}

const activeTab = ref<TodoTab>("all");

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

/** 已处理样本占比。总数为 0 时记为 0，正数按 HALF_UP 取整。 */
function toPercent(processedCount: number, sampleTotal: number): number {
  if (sampleTotal <= 0) return 0;
  return Math.round((processedCount / sampleTotal) * 100);
}

/** 页签组件可能回传数字或其他文案，只接受本模块的三个页签。 */
function isTodoTab(key: string | number): key is TodoTab {
  return TODO_TABS.some((tab) => tab === key);
}

function handleTabChange(key: string | number) {
  if (!isTodoTab(key)) return;
  activeTab.value = key;
}

/** 待办按钮暂不跳转。保留 taskId，后续再接具体页面。 */
function handleTodoAction(_taskId: number) {
  return;
}

/** 生成标注或质检行。进度用已处理数和样本总数。 */
function toRowView(item: WorkbenchTask): TodoRowView {
  const percent = toPercent(item.processedCount, item.sampleTotal);
  const actionKey = item.taskType === "ANNOTATION" ? "annotation" : "quality";
  return {
    taskId: item.taskId,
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
const visibleTodos = computed(() => {
  const taskType =
    activeTab.value === "all" ? undefined : TAB_TASK_TYPE[activeTab.value];
  const source = taskType
    ? props.items.filter((item) => item.taskType === taskType)
    : props.items;
  return source.map(toRowView);
});
</script>

<template>
  <div class="workbench-todos">
    <a-tabs class="wt-tabs" :active-key="activeTab" @change="handleTabChange">
      <a-tab-pane v-for="tab in tabOptions" :key="tab.key" :tab="tab.label" />
    </a-tabs>
    <p v-if="!visibleTodos.length" class="wt-empty font-sm">
      {{ $t("workbench.todos.empty") }}
    </p>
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
          @click="handleTodoAction(item.taskId)"
        >
          {{ item.actionLabel }}
        </a-button>
      </li>
    </ul>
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

.wt-empty {
  margin: 0;
  padding: 32px 24px;
  color: var(--dm-text-3);
}

.wt-list {
  margin: 0;
  padding: 0;
  list-style: none;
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
