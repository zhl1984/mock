<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { CalendarOutlined, SearchOutlined } from "@ant-design/icons-vue";
import type { WorkbenchProject, WorkbenchTaskType } from "@/api/workbench";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { pushWorkbenchTaskRoute } from "@/views/workbench/pushTaskRoute";

const props = defineProps<{
  items: WorkbenchProject[];
}>();

const { t } = useI18n();
const router = useRouter();

const CLAIM_TABS = ["all", "annotation", "quality"] as const;
type ClaimTab = (typeof CLAIM_TABS)[number];

interface ClaimCardView {
  projectCode: string;
  projectName: string;
  categoryLabel: string;
  deadlineLabel: string;
  taskLabel: string;
  taskCount: number;
  sampleLabel: string;
  sampleCount: number;
  progressLabel: string;
  progressPercent: number;
}

/** 页签与后端任务类型的对应关系。全部页签不筛选。 */
const TAB_TASK_TYPE: Record<Exclude<ClaimTab, "all">, WorkbenchTaskType> = {
  annotation: "ANNOTATION",
  quality: "QUALITY",
};

const activeTab = ref<ClaimTab>("all");
const keyword = ref("");

/** 页签组件可能回传其他 key，不能写进当前筛选。 */
function isClaimTab(key: string | number): key is ClaimTab {
  return CLAIM_TABS.some((tab) => tab === key);
}

function handleTabChange(key: string | number) {
  if (!isClaimTab(key)) return;
  activeTab.value = key;
}

/**
 * 进入任务管理的项目任务页。
 * 路径参数使用项目编码 projectCode，不额外请求。
 * 任务管理路由未注册时停留在工作台，并提示联系管理员开启菜单。
 */
function handleEnter(projectCode: string) {
  pushWorkbenchTaskRoute(router, {
    name: "task-management-project-task",
    params: { id: projectCode },
  });
}

/** 项目名称和 projectCode 都参与匹配，忽略首尾空格和大小写。 */
function matchesKeyword(item: WorkbenchProject, rawKeyword: string) {
  const normalized = rawKeyword.trim().toLowerCase();
  if (!normalized) return true;
  return (
    item.projectName.toLowerCase().includes(normalized) ||
    item.projectCode.toLowerCase().includes(normalized)
  );
}

/** 数据类型大类按编码翻译。缺失或未配置文案时不把空值渲染成空白标签。 */
function resolveCategoryLabel(category: string | null): string {
  if (!category) return DEFAULT_EMPTY_TEXT;
  const key = `workbench.claimable.categories.${category}`;
  const translated = t(key);
  return translated === key ? category : translated;
}

/** 数量文案随唯一职责切换，计数仍用 taskCount 和 sampleCount。 */
function resolveCountLabels(taskType: WorkbenchTaskType): {
  taskLabel: string;
  sampleLabel: string;
} {
  const kind = taskType === "ANNOTATION" ? "annotation" : "quality";
  return {
    taskLabel: t(`workbench.claimable.metrics.${kind}Tasks`),
    sampleLabel: t(`workbench.claimable.metrics.${kind}Samples`),
  };
}

const searchedItems = computed(() =>
  props.items.filter((item) => matchesKeyword(item, keyword.value)),
);

const tabOptions = computed(() => {
  const counts = {
    all: searchedItems.value.length,
    annotation: searchedItems.value.filter(
      (item) => item.taskType === "ANNOTATION",
    ).length,
    quality: searchedItems.value.filter((item) => item.taskType === "QUALITY")
      .length,
  };
  return CLAIM_TABS.map((key) => ({
    key,
    label: t(`workbench.claimable.tabs.${key}`, { count: counts[key] }),
  }));
});

/** 当前页签下的卡片。职责不匹配的项目不出现在该页签。 */
const visibleCards = computed(() => {
  const taskType =
    activeTab.value === "all" ? undefined : TAB_TASK_TYPE[activeTab.value];
  return searchedItems.value.flatMap((item) => {
    if (taskType && item.taskType !== taskType) return [];
    const labels = resolveCountLabels(item.taskType);
    return [
      {
        projectCode: item.projectCode,
        projectName: item.projectName,
        categoryLabel: resolveCategoryLabel(item.projectTypeCategory),
        deadlineLabel: t("workbench.claimable.deadline", {
          date: item.deadline ?? DEFAULT_EMPTY_TEXT,
        }),
        taskLabel: labels.taskLabel,
        taskCount: item.taskCount,
        sampleLabel: labels.sampleLabel,
        sampleCount: item.sampleCount,
        progressLabel: t("workbench.claimable.progress", {
          percent: item.progressPercent,
        }),
        progressPercent: item.progressPercent,
      } satisfies ClaimCardView,
    ];
  });
});
</script>

<template>
  <div class="workbench-claimable">
    <div class="wc-toolbar">
      <a-tabs class="wc-tabs" :active-key="activeTab" @change="handleTabChange">
        <a-tab-pane v-for="tab in tabOptions" :key="tab.key" :tab="tab.label" />
      </a-tabs>
      <a-input
        v-model:value="keyword"
        class="wc-search"
        size="large"
        allow-clear
        :placeholder="$t('workbench.claimable.search')"
      >
        <template #prefix><SearchOutlined /></template>
      </a-input>
    </div>
    <div v-if="!visibleCards.length" class="wc-empty">
      <a-empty :description="$t('workbench.claimable.empty')" />
    </div>
    <ul v-else class="wc-grid">
      <li v-for="item in visibleCards" :key="item.projectCode" class="wc-card">
        <div class="wc-head">
          <span class="wc-name font-md">{{ item.projectName }}</span>
          <span class="wc-modality font-xs">{{ item.categoryLabel }}</span>
        </div>
        <p class="wc-id font-xs">{{ item.projectCode }}</p>
        <p class="wc-deadline font-base">
          <CalendarOutlined />
          <span>{{ item.deadlineLabel }}</span>
        </p>
        <div class="wc-stats">
          <div>
            <p class="wc-stat-label font-base">{{ item.taskLabel }}</p>
            <p class="wc-stat-value font-xxl">{{ item.taskCount }}</p>
          </div>
          <div>
            <p class="wc-stat-label font-base">{{ item.sampleLabel }}</p>
            <p class="wc-stat-value font-xxl">{{ item.sampleCount }}</p>
          </div>
        </div>
        <div class="wc-footer">
          <div class="wc-progress">
            <span class="wc-progress-text font-xs">{{
              item.progressLabel
            }}</span>
            <a-progress
              :percent="item.progressPercent"
              :show-info="false"
              size="small"
            />
          </div>
          <a-button type="primary" @click="handleEnter(item.projectCode)">
            {{ $t("workbench.claimable.enter") }}
          </a-button>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped lang="less">
.wc-toolbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.wc-tabs {
  flex: 1;
  min-width: 0;
}

.wc-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.wc-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}

/* 只去掉页签栏通栏底线，选中项指示条仍保留。 */
.wc-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: 0;
}

.wc-search {
  width: 260px;
  height: 40px;
  flex: 0 0 260px;
  margin-bottom: 8px;
}

/* 无匹配项目时在工具栏下方水平、垂直居中。 */
.wc-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 220px;
  margin-top: 16px;
}

.wc-empty :deep(.ant-empty) {
  margin-inline: 0;
}

.wc-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
}

.wc-card {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 16px 16px 14px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.wc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.wc-name {
  overflow: hidden;
  color: var(--dm-text);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wc-modality {
  flex: 0 0 auto;
  align-items: center;
  padding: 0 8px;
  height: 22px;
  border: 1px solid #d9d9d9;
  border-radius: 11px;
  color: rgba(0, 0, 0, 0.88);
  background: rgba(0, 0, 0, 0.02);
}

.wc-id,
.wc-deadline,
.wc-stat-label,
.wc-stat-value,
.wc-progress-text {
  margin: 0;
}

.wc-id {
  margin-top: 6px;
  color: var(--dm-text-3);
}

.wc-deadline {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  color: var(--dm-text-3);
}

.wc-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 16px;
}

.wc-stat-label {
  color: var(--dm-text-3);
}

.wc-stat-value {
  margin-top: 4px;
  color: var(--dm-text);
  font-weight: 500;
  line-height: 1.2;
}

.wc-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--dm-border-2);
}

.wc-progress {
  flex: 1;
  min-width: 0;
}

.wc-progress-text {
  display: block;
  margin-bottom: 6px;
  color: var(--dm-text-3);
}

.wc-progress :deep(.ant-progress) {
  margin: 0;
}

.wc-progress :deep(.ant-progress-outer) {
  margin-inline-end: 0;
}

@media (max-width: 1100px) {
  .wc-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .wc-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .wc-search {
    width: 100%;
    flex-basis: auto;
    margin-bottom: 0;
  }

  .wc-grid {
    grid-template-columns: 1fr;
  }
}
</style>
