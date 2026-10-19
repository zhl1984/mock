<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { Grid, message } from "ant-design-vue";
import {
  CalendarOutlined,
  CarryOutFilled,
  CheckSquareFilled,
  FileTextFilled,
  FundFilled,
  ReloadOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";

import { WORKBENCH_QUALITY_REMINDERS } from "@/api/operator-workbench";
import StatisticMetric from "@/components/StatisticMetric.vue";
import {
  WORKBENCH_CURRENT_TASKS,
  WORKBENCH_ANNOUNCEMENTS,
  WORKBENCH_OVERVIEW,
  createWorkbenchProjects,
  type WorkbenchTaskKind,
} from "./mock-data";

type ProjectFilter = "all" | WorkbenchTaskKind;
type TaskFilter = ProjectFilter | "rework";
type TaskRow = {
  id: string;
  kind: WorkbenchTaskKind | "rework";
  projectName: string;
  taskName: string;
  detail: string;
  deadline: string;
  quantityText: string;
  progress: number;
  actionText: string;
};
type CarouselControls = { prev: () => void; next: () => void };

const { t } = useI18n();
const router = useRouter();
const screens = Grid.useBreakpoint();
// 由现有响应式能力同步标签间距，避免视口变更后保留旧溢出测量。
const taskTabGutter = computed(() => (screens.value.xs ? 8 : 24));
const projects = ref(createWorkbenchProjects());
const activeFilter = ref<ProjectFilter>("all");
const activeTaskFilter = ref<TaskFilter>("all");
const TASK_PAGE_SIZE = 5;
const taskCurrentPage = ref(1);
const searchInput = ref("");
const refreshing = ref(false);
const carousel = ref<CarouselControls>();
const announcementWheelLocked = ref(false);
let announcementWheelTimer: number | undefined;
let refreshTimer: number | undefined;

// 任务状态来自独立字段，不通过按钮文字推断，避免翻译影响筛选。
const taskFilters = computed(() => [
  { key: "all", label: t("operatorWorkbench.allTasks") },
  { key: "annotation", label: t("operatorWorkbench.annotationTasks") },
  { key: "review", label: t("operatorWorkbench.reviewTasks") },
  { key: "rework", label: t("operatorWorkbench.reworkTasks") },
]);

// 原质检提醒合并到返修任务，保留每条记录和对应详情 ID。
const tasks = computed<TaskRow[]>(() => [
  ...WORKBENCH_QUALITY_REMINDERS.map(
    (item): TaskRow => ({
      id: item.id,
      kind: "rework",
      projectName: item.project,
      taskName: item.task,
      detail: item.sample,
      deadline: "",
      quantityText: t("operatorWorkbench.rejectedBy", item),
      progress: 0,
      actionText: t("operatorWorkbench.rework"),
    }),
  ),
  ...WORKBENCH_CURRENT_TASKS.map(
    (task): TaskRow => ({
      ...task,
      detail: task.deadlineText,
    }),
  ),
]);

// 任务标签与下方项目筛选互相独立，返修优先后，标注和质检按截止时间倒序。
const visibleTasks = computed(() => {
  const filteredTasks = tasks.value.filter(
    (task) =>
      activeTaskFilter.value === "all" || task.kind === activeTaskFilter.value,
  );
  const reworkTasks = filteredTasks.filter((task) => task.kind === "rework");
  const activeTasks = filteredTasks
    .filter((task) => task.kind !== "rework")
    .sort((left, right) => right.deadline.localeCompare(left.deadline));
  return [...reworkTasks, ...activeTasks];
});

// 分页只截取已筛选、排序的列表，不影响完整数量和任务操作。
const pagedTasks = computed(() => {
  const start = (taskCurrentPage.value - 1) * TASK_PAGE_SIZE;
  return visibleTasks.value.slice(start, start + TASK_PAGE_SIZE);
});

/** 切换待办标签回到第一页，避免较少结果落在空的末页。 */
watch(activeTaskFilter, () => {
  taskCurrentPage.value = 1;
});

/** 沿用平台列表的范围与总数文案。 */
function showTaskTotal(total: number, range: [number, number]): string {
  return t("ruleCenter.pagination", {
    start: range[0],
    end: range[1],
    total,
  });
}

// 原始类型用于互斥筛选，翻译后的指标仅用于展示，不参与搜索或计数。
const projectMetricKeys = {
  annotation: {
    tasks: "operatorWorkbench.availableAnnotationTasks",
    samples: "operatorWorkbench.annotationSamples",
  },
  review: {
    tasks: "operatorWorkbench.availableReviewTasks",
    samples: "operatorWorkbench.reviewSamples",
  },
};

// 项目名称/编号搜索与当前用户的单一任务类型筛选组合生效。
const visibleProjects = computed(() => {
  const keyword = searchInput.value.trim().toLowerCase();
  return projects.value
    .filter((project) => {
      const matchesFilter =
        activeFilter.value === "all" || project.kind === activeFilter.value;
      const matchesKeyword =
        !keyword ||
        project.name.toLowerCase().includes(keyword) ||
        project.code.toLowerCase().includes(keyword);
      return matchesFilter && matchesKeyword;
    })
    .map((project) => ({
      ...project,
      taskLabelDisplay: t(projectMetricKeys[project.kind].tasks),
      sampleLabelDisplay: t(projectMetricKeys[project.kind].samples),
    }));
});

const projectFilters = computed(() => [
  {
    key: "all",
    label: t("operatorWorkbench.allProjects"),
    count: projects.value.length,
  },
  {
    key: "annotation",
    label: t("operatorWorkbench.hasAnnotation"),
    count: projects.value.filter((project) => project.kind === "annotation")
      .length,
  },
  {
    key: "review",
    label: t("operatorWorkbench.hasReview"),
    count: projects.value.filter((project) => project.kind === "review").length,
  },
]);

// 可领取任务汇总所有可见项目，不随下方筛选变化；今日产出独立于任务进度。
const overviewMetrics = computed(() => [
  {
    key: "projects",
    label: t("operatorWorkbench.projects"),
    value: projects.value.length,
    icon: FundFilled,
  },
  {
    key: "availableTasks",
    label: t("operatorWorkbench.availableTasks"),
    value: projects.value.reduce(
      (total, project) => total + project.availableTaskCount,
      0,
    ),
    icon: CarryOutFilled,
  },
  {
    key: "annotation",
    label: t("operatorWorkbench.annotationSamples"),
    value: WORKBENCH_OVERVIEW.availableAnnotationSamples,
    icon: FileTextFilled,
  },
  {
    key: "review",
    label: t("operatorWorkbench.reviewSamples"),
    value: WORKBENCH_OVERVIEW.availableReviewSamples,
    icon: CheckSquareFilled,
  },
  {
    key: "annotatedToday",
    label: t("operatorWorkbench.annotatedToday"),
    value: WORKBENCH_OVERVIEW.annotatedToday,
    icon: FileTextFilled,
  },
  {
    key: "reviewedToday",
    label: t("operatorWorkbench.reviewedToday"),
    value: WORKBENCH_OVERVIEW.reviewedToday,
    icon: CheckSquareFilled,
  },
]);

// 稳定排序让置顶公告先展示，其余公告保持原顺序。
const announcements = [...WORKBENCH_ANNOUNCEMENTS].sort(
  (left, right) => Number(Boolean(right.pinned)) - Number(Boolean(left.pinned)),
);

/** 鼠标滚轮按垂直方向切换公告，并限制连续触发造成的跳项。 */
function handleAnnouncementWheel(event: WheelEvent): void {
  if (announcements.length < 2 || announcementWheelLocked.value) return;

  announcementWheelLocked.value = true;
  if (event.deltaY > 0) {
    carousel.value?.next();
  } else if (event.deltaY < 0) {
    carousel.value?.prev();
  }

  announcementWheelTimer = window.setTimeout(() => {
    announcementWheelLocked.value = false;
  }, 450);
}

/** 返修保留原质检详情入口，标注/质检保持未接通工作区的反馈。 */
function continueTask(task: TaskRow): void {
  // 返修记录使用原任务 ID，不丢失原质检提醒的处理入口。
  if (task.kind === "rework" && router.hasRoute("quality-task-detail")) {
    void router.push({ name: "quality-task-detail", params: { id: task.id } });
    return;
  }
  // 旧质检任务菜单当前已停用，路由缺失时与其他工作区一致提示建设中。
  message.info(t("operatorWorkbench.building"));
}

/** 与总览页一致提供刷新加载反馈，Mock 阶段不重置当前筛选或任务状态。 */
function handleRefresh(): void {
  // 同一轮加载不重复启动计时器，避免后一次刷新被前一次计时器提前结束。
  if (refreshing.value) return;
  refreshing.value = true;
  refreshTimer = window.setTimeout(() => {
    refreshing.value = false;
    refreshTimer = undefined;
  }, 400);
}

// 离开页面时清理刷新及滚轮锁定定时器；轮播组件自行销毁内部计时器。
onBeforeUnmount(() => {
  window.clearTimeout(refreshTimer);
  window.clearTimeout(announcementWheelTimer);
});
</script>

<template>
  <main class="operator-workbench">
    <header class="ow-page-header flex-between gap-24">
      <h1 class="font-xxl">{{ t("operatorWorkbench.title") }}</h1>
      <a-button
        data-refresh-workbench
        type="primary"
        :loading="refreshing"
        @click="handleRefresh"
      >
        <template #icon><ReloadOutlined /></template>
        {{ t("operatorWorkbench.refresh") }}
      </a-button>
    </header>
    <div class="ow-dashboard-grid flex-column">
      <section
        class="ow-announcement-panel items-center"
        :aria-label="t('operatorWorkbench.announcements')"
        @wheel.prevent.stop="handleAnnouncementWheel"
      >
        <div class="ow-announcement-carousel">
          <a-carousel
            v-if="announcements.length"
            ref="carousel"
            :autoplay="announcements.length > 1"
            :autoplay-speed="5000"
            :dots="false"
            :pause-on-hover="true"
            vertical
          >
            <div
              v-for="announcement in announcements"
              :key="announcement.id"
              data-announcement
            >
              <div class="ow-announcement-line items-center">
                <a-tag color="blue">{{
                  announcement.pinned
                    ? t("operatorWorkbench.pinned")
                    : announcement.category
                }}</a-tag>
                <span class="ow-announcement-title font-base">
                  {{ announcement.title }}
                </span>
                <time
                  class="ow-announcement-time font-base"
                  :datetime="announcement.publishedAt"
                >
                  {{ announcement.publishedAt }}
                </time>
              </div>
            </div>
          </a-carousel>
          <span v-else class="font-base">{{
            t("operatorWorkbench.noAnnouncements")
          }}</span>
        </div>
        <div class="ow-announcement-tools items-center">
          <span class="ow-announcement-all font-base">
            {{ t("operatorWorkbench.allAnnouncements") }}
          </span>
        </div>
      </section>

      <section class="ow-overview-block" aria-labelledby="work-overview-title">
        <header class="ow-panel-head flex">
          <h2 id="work-overview-title" class="font-xl">
            {{ t("operatorWorkbench.workTitle") }}
          </h2>
          <p class="font-xs">{{ t("operatorWorkbench.workDescription") }}</p>
        </header>
        <div class="ow-metric-grid">
          <StatisticMetric
            v-for="metric in overviewMetrics"
            :key="metric.key"
            data-overview-metric
            :data-metric="metric.key"
            class="ow-metric"
            :label="metric.label"
            :value="metric.value"
            :icon="metric.icon"
          />
        </div>
      </section>

      <section class="ow-current-panel" aria-labelledby="current-tasks-title">
        <header class="ow-panel-head flex">
          <h2 id="current-tasks-title" class="font-xl">
            {{ t("operatorWorkbench.tasksTitle") }}
          </h2>
          <p class="font-xs">{{ t("operatorWorkbench.tasksDescription") }}</p>
        </header>
        <div class="ow-current-list">
          <a-tabs
            v-model:active-key="activeTaskFilter"
            :tab-bar-gutter="taskTabGutter"
            class="ow-task-tabs"
            :aria-label="t('operatorWorkbench.tasksTitle')"
          >
            <a-tab-pane
              v-for="filter in taskFilters"
              :key="filter.key"
              :tab="filter.label"
            />
          </a-tabs>
          <article
            v-for="task in pagedTasks"
            :key="task.id"
            data-current-task
            :data-task-kind="task.kind"
            class="ow-current-task"
          >
            <div class="ow-task-main">
              <div class="ow-task-title items-center">
                <h3 class="font-md">{{ task.taskName }}</h3>
                <a-tag v-if="task.kind === 'rework'" color="orange">{{
                  t("operatorWorkbench.reworkTasks")
                }}</a-tag>
              </div>
              <p class="ow-task-meta font-base">
                {{ task.projectName }} · {{ task.detail }}
              </p>
            </div>
            <div class="ow-progress-wrap">
              <span class="ow-task-quantity font-base"
                >{{ task.quantityText
                }}<template v-if="task.kind !== 'rework'">
                  · {{ task.progress }}%</template
                ></span
              >
              <a-progress
                v-if="task.kind !== 'rework'"
                :percent="task.progress"
                :show-info="false"
                size="small"
              />
            </div>
            <a-button
              :type="task.kind === 'rework' ? 'primary' : 'default'"
              class="ow-task-action"
              @click="continueTask(task)"
              >{{ task.actionText }}</a-button
            >
          </article>
          <a-empty
            v-if="!visibleTasks.length"
            class="ow-task-empty"
            :description="t('operatorWorkbench.noTasks')"
          />
          <div
            v-if="visibleTasks.length > TASK_PAGE_SIZE"
            class="ow-task-pagination pd-16"
          >
            <a-pagination
              v-model:current="taskCurrentPage"
              :page-size="TASK_PAGE_SIZE"
              :total="visibleTasks.length"
              :show-size-changer="false"
              :show-total="showTaskTotal"
            />
          </div>
        </div>
      </section>

      <section
        class="ow-project-panel"
        aria-labelledby="available-projects-title"
      >
        <header class="ow-panel-head flex">
          <h2 id="available-projects-title" class="font-xl">
            {{ t("operatorWorkbench.availableTitle") }}
          </h2>
          <p class="font-xs">
            {{ t("operatorWorkbench.availableDescription") }}
          </p>
        </header>
        <div class="ow-project-toolbar flex-between">
          <a-tabs
            v-model:active-key="activeFilter"
            class="ow-project-tabs flex-1"
            :aria-label="t('operatorWorkbench.availableTitle')"
          >
            <a-tab-pane
              v-for="filter in projectFilters"
              :key="filter.key"
              :tab="`${filter.label} (${filter.count})`"
            />
          </a-tabs>
          <div class="ow-project-tools items-center">
            <a-input
              v-model:value="searchInput"
              data-project-search
              allow-clear
              class="ow-project-search"
              :placeholder="t('operatorWorkbench.searchPlaceholder')"
              ><template #prefix><SearchOutlined /></template
            ></a-input>
          </div>
        </div>
        <div class="ow-project-grid">
          <article
            v-for="project in visibleProjects"
            :key="project.id"
            data-project-card
            :data-project-kind="project.kind"
            class="ow-project-card"
          >
            <header class="ow-project-head flex-between">
              <h3 class="font-md">{{ project.name }}</h3>
              <a-tag>{{ project.type }}</a-tag>
            </header>
            <span class="ow-project-code font-xs">{{ project.code }}</span>
            <p class="ow-project-deadline font-base items-center">
              <CalendarOutlined />{{
                t("operatorWorkbench.deadline", { date: project.deadline })
              }}
            </p>
            <div class="ow-project-stats">
              <div>
                <span class="font-base">{{ project.taskLabelDisplay }}</span
                ><strong class="font-xxl">{{
                  project.availableTaskCount
                }}</strong>
              </div>
              <div>
                <span class="font-base">{{ project.sampleLabelDisplay }}</span
                ><strong class="font-xxl">{{
                  project.availableSampleCount
                }}</strong>
              </div>
            </div>
            <footer class="ow-project-footer flex-between">
              <div class="ow-project-progress">
                <span class="font-xs"
                  >{{ t("operatorWorkbench.progress") }} ·
                  {{ project.progress }}%</span
                ><a-progress
                  :percent="project.progress"
                  :show-info="false"
                  size="small"
                />
              </div>
              <a-button type="primary" class="ow-enter-project-button">{{
                t("operatorWorkbench.enterProject")
              }}</a-button>
            </footer>
          </article>
          <a-empty
            v-if="!visibleProjects.length"
            class="ow-project-empty"
            :description="t('operatorWorkbench.noProjects')"
          />
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.operator-workbench {
  box-sizing: border-box;
  width: 100%;
  max-width: 1520px;
  min-width: 0;
  margin: 0 auto;
  padding: 40px 24px 24px;
  color: var(--dm-text);
}
.ow-page-header {
  min-height: 72px;
  margin-bottom: 22px;
}
.ow-page-header h1 {
  margin: 0;
  line-height: 32px;
}
.ow-dashboard-grid {
  gap: 24px;
}
.ow-panel-head {
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}
.ow-panel-head h2,
.ow-task-title h3,
.ow-project-head h3 {
  margin: 0;
  font-weight: 600;
}
.ow-panel-head p,
.ow-task-meta,
.ow-project-deadline {
  margin: 0;
  color: var(--dm-text-3);
}
.ow-metric-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  padding: 56px 28px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.ow-metric {
  min-width: 0;
  padding: 0 16px;
}
.ow-metric {
  border-left: 1px solid var(--dm-border-2);
}
.ow-metric:first-child {
  border-left: 0;
}
.ow-announcement-panel {
  gap: 16px;
  min-width: 0;
  padding: 12px 16px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.ow-announcement-carousel {
  height: 32px;
  min-width: 0;
  flex: 1;
}
.ow-announcement-carousel :deep(.ant-carousel),
.ow-announcement-carousel :deep(.slick-slider),
.ow-announcement-carousel :deep(.slick-list),
.ow-announcement-carousel :deep(.slick-track) {
  height: 100%;
}
.ow-announcement-line {
  gap: 12px;
  min-height: 32px;
}
.ow-announcement-line :deep(.ant-tag) {
  flex: 0 0 auto;
  margin: 0;
}
.ow-announcement-title {
  flex: 1;
  overflow: hidden;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dm-text);
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ow-announcement-time {
  flex: 0 0 auto;
  color: var(--dm-text-3);
  white-space: nowrap;
}
.ow-announcement-tools {
  gap: 4px;
  flex: 0 0 auto;
}
.ow-announcement-all {
  color: var(--dm-primary);
  white-space: nowrap;
}
.ow-current-list {
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.ow-task-tabs :deep(.ant-tabs-nav) {
  margin: 0;
  padding: 0 24px;
}
.ow-task-tabs :deep(.ant-tabs-tab) {
  padding: 16px 0;
}
.ow-task-tabs :deep(.ant-tabs-content-holder),
.ow-project-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
.ow-current-task {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 240px 128px;
  align-items: center;
  gap: 24px;
  min-height: 96px;
  padding: 20px 24px;
  border-bottom: 1px solid var(--dm-border-2);
}
.ow-current-task:last-child {
  border-bottom: 0;
}
.ow-task-pagination {
  display: flex;
  justify-content: flex-end;
}
.ow-task-pagination :deep(.ant-pagination) {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  row-gap: 8px;
}
@media (max-width: 760px) {
  .ow-task-pagination :deep(.ant-pagination-total-text) {
    flex-basis: 100%;
    text-align: right;
  }
}
.ow-task-main,
.ow-progress-wrap {
  min-width: 0;
}
.ow-task-title {
  gap: 8px;
  flex-wrap: wrap;
}
.ow-task-title h3,
.ow-task-meta {
  overflow-wrap: anywhere;
}
.ow-task-meta {
  margin-top: 8px;
}
.ow-task-quantity {
  color: var(--dm-text-3);
}
.ow-task-action {
  width: 128px;
  height: 40px;
}
.ow-task-action.ant-btn-default {
  color: var(--dm-primary);
  border-color: var(--dm-primary-border);
}
.ow-task-empty {
  margin: 32px 0;
}
.ow-project-toolbar {
  gap: 24px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.ow-project-tabs :deep(.ant-tabs-nav) {
  margin: 0;
}
.ow-project-tools {
  gap: 8px;
  max-width: 100%;
}
.ow-project-search {
  width: 240px;
  min-width: 0;
}
.ow-project-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.ow-project-card {
  min-width: 0;
  padding: 20px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.ow-project-head {
  gap: 8px;
  align-items: flex-start;
}
.ow-project-head h3 {
  overflow-wrap: anywhere;
}
.ow-project-head :deep(.ant-tag) {
  margin: 0;
  flex: 0 0 auto;
}
.ow-project-code {
  display: block;
  margin-top: 6px;
  overflow-wrap: anywhere;
  color: var(--dm-text-3);
}
.ow-project-deadline {
  gap: 6px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.ow-project-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-top: 20px;
}
.ow-project-stats span {
  color: var(--dm-text-3);
}
.ow-project-stats strong {
  display: block;
  margin-top: 8px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.ow-project-footer {
  gap: 16px;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--dm-border-2);
}
.ow-project-progress {
  min-width: 0;
  flex: 1;
  color: var(--dm-text-3);
}
.ow-project-empty {
  grid-column: 1 / -1;
  padding: 24px;
}
@media (max-width: 1400px) {
  .ow-metric-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    row-gap: 24px;
  }
  .ow-metric:nth-child(3n + 1) {
    border-left: 0;
  }
}
@media (max-width: 1100px) {
  .ow-project-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .ow-current-task {
    grid-template-columns: minmax(0, 1fr) 200px 128px;
    gap: 16px;
  }
}
@media (max-width: 768px) {
  .ow-metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    row-gap: 24px;
  }
  .ow-metric:nth-child(n) {
    border-left: 1px solid var(--dm-border-2);
  }
  .ow-metric:nth-child(2n + 1) {
    border-left: 0;
  }
  .ow-announcement-panel {
    flex-wrap: wrap;
  }
  .ow-announcement-carousel {
    flex-basis: 100%;
  }
  .ow-announcement-tools {
    margin-left: auto;
  }
  .ow-current-task {
    grid-template-columns: minmax(0, 1fr) 128px;
  }
  .ow-task-main {
    grid-column: 1 / -1;
  }
  .ow-progress-wrap {
    grid-column: 1;
  }
  .ow-project-tabs {
    flex-basis: 100%;
  }
  .ow-project-footer {
    flex-wrap: wrap;
  }
}
@media (max-width: 480px) {
  .operator-workbench {
    padding: 40px 16px 24px;
  }
  .ow-metric-grid {
    grid-template-columns: 1fr;
    padding: 28px 24px;
  }
  .ow-metric {
    padding: 0;
    justify-content: flex-start;
  }
  .ow-metric:nth-child(n) {
    border-left: 0;
  }
  .ow-project-grid {
    grid-template-columns: 1fr;
  }
  .ow-project-tools {
    width: 100%;
  }
  .ow-project-search {
    flex: 1;
  }
  .ow-task-tabs :deep(.ant-tabs-nav) {
    padding: 0 12px;
  }
  .ow-current-task {
    grid-template-columns: minmax(0, 1fr);
    padding: 16px;
  }
  .ow-task-action {
    grid-column: 1;
    justify-self: end;
  }
}
</style>
