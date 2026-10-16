<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { WorkbenchTodo } from "@/api/workbench";

const props = defineProps<{
  items: WorkbenchTodo[];
}>();

const { t } = useI18n();

const TODO_TABS = ["all", "annotation", "quality", "rework"] as const;
type TodoTab = (typeof TODO_TABS)[number];

interface TodoProgressView {
  label: string;
  percent: number;
}

interface TodoRowView {
  id: string;
  title: string;
  meta: string;
  reworkTag: string;
  ghost: boolean;
  actionLabel: string;
  progress: TodoProgressView | null;
  returnedLabel: string;
}

const activeTab = ref<TodoTab>("all");

const tabOptions = computed(() =>
  TODO_TABS.map((key) => ({
    key,
    label: t(`workbench.todos.tabs.${key}`),
  })),
);

/** 非法日期保持原值，避免静态数据写错时整行副标题空白。 */
function formatDeadline(deadline: string): string {
  const matched = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadline);
  if (!matched) return deadline;
  return t("workbench.todos.deadline", {
    year: matched[1],
    month: matched[2],
    day: matched[3],
  });
}

/** 总数为 0 时进度记为 0，避免除零得到 NaN。 */
function toPercent(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((completed / total) * 100);
}

/** 页签组件可能回传数字或其他文案，只接受本模块的四个页签。 */
function isTodoTab(key: string | number): key is TodoTab {
  return TODO_TABS.some((tab) => tab === key);
}

function handleTabChange(key: string | number) {
  if (!isTodoTab(key)) return;
  activeTab.value = key;
}

/** 待办按钮暂不跳转。保留任务 id，后续再接具体页面。 */
function handleTodoAction(_todoId: string) {
  return;
}

/** 按类型生成一行展示数据。返修用退回信息，标注和质检用进度。 */
function toRowView(item: WorkbenchTodo): TodoRowView {
  if (item.kind === "rework") {
    return {
      id: item.id,
      title: item.title,
      meta: t("workbench.todos.sampleMeta", {
        project: item.projectName,
        code: item.sampleCode,
      }),
      reworkTag: t("workbench.todos.tabs.rework"),
      ghost: false,
      actionLabel: t("workbench.todos.actions.rework"),
      progress: null,
      returnedLabel: t("workbench.todos.returned", {
        name: item.returnedBy,
        time: item.returnedAgo,
      }),
    };
  }
  const percent = toPercent(item.completed, item.total);
  return {
    id: item.id,
    title: item.title,
    meta: t("workbench.todos.projectMeta", {
      project: item.projectName,
      deadline: formatDeadline(item.deadline),
    }),
    reworkTag: "",
    ghost: true,
    actionLabel: t(`workbench.todos.actions.${item.kind}`),
    progress: {
      label: t("workbench.todos.progress", {
        completed: item.completed,
        total: item.total,
        percent,
      }),
      percent,
    },
    returnedLabel: "",
  };
}

/** 全部沿用接口顺序；其他页签只留当前类型。 */
const visibleTodos = computed(() => {
  const source =
    activeTab.value === "all"
      ? props.items
      : props.items.filter((item) => item.kind === activeTab.value);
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
      <li v-for="item in visibleTodos" :key="item.id" class="wt-row">
        <div class="wt-main">
          <div class="wt-title-line">
            <span class="wt-title font-md">{{ item.title }}</span>
            <span v-if="item.reworkTag" class="wt-tag font-xs">{{
              item.reworkTag
            }}</span>
          </div>
          <p class="wt-meta font-base">{{ item.meta }}</p>
        </div>
        <div class="wt-side">
          <template v-if="item.progress">
            <span class="wt-progress-text font-base">{{
              item.progress.label
            }}</span>
            <a-progress
              :percent="item.progress.percent"
              :show-info="false"
              size="small"
            />
          </template>
          <span v-else class="wt-return font-base">{{
            item.returnedLabel
          }}</span>
        </div>
        <a-button
          class="option-btn"
          type="primary"
          :ghost="item.ghost"
          @click="handleTodoAction(item.id)"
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

.wt-title-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.wt-title {
  overflow: hidden;
  color: var(--dm-text);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wt-tag {
  flex: 0 0 auto;
  align-items: center;
  padding: 0 8px;
  height: 22px;
  border: 1px solid #ffd591;
  border-radius: 11px;
  color: #d46b08;
  background: #fff7e6;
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

.wt-return {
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
