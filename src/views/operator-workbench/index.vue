<script setup lang="ts">
import { computed, ref } from "vue";
import { message } from "ant-design-vue";
import {
  ArrowRightOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  EditOutlined,
  FileTextOutlined,
  FolderOpenOutlined,
  NotificationOutlined,
  ReloadOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";

import QualityReminderCard from "../work-overview/components/QualityReminderCard.vue";

import {
  WORKBENCH_CURRENT_TASKS,
  WORKBENCH_ANNOUNCEMENTS,
  createWorkbenchProjects,
  type WorkbenchProject,
  type WorkbenchTaskKind,
} from "./mock-data";

type ProjectFilter = "all" | WorkbenchTaskKind;

const projects = ref(createWorkbenchProjects());
const activeFilter = ref<ProjectFilter>("all");
const searchInput = ref("");
const drawerOpen = ref(false);
const selectedProjectId = ref<string>();
const claimedTasks = ref<string[]>([]);
const annotationAvailable = ref(486);
const reviewAvailable = ref(124);
const refreshing = ref(false);

const selectedProject = computed(() =>
  projects.value.find((project) => project.id === selectedProjectId.value),
);

const visibleProjects = computed(() => {
  const keyword = searchInput.value.trim().toLowerCase();
  return projects.value.filter((project) => {
    const matchesFilter =
      activeFilter.value === "all" ||
      project.kinds.includes(activeFilter.value);
    const matchesKeyword =
      !keyword ||
      project.name.toLowerCase().includes(keyword) ||
      project.code.toLowerCase().includes(keyword);
    return matchesFilter && matchesKeyword;
  });
});

const projectFilters = computed(() => [
  { key: "all" as const, label: "全部项目", count: projects.value.length },
  {
    key: "annotation" as const,
    label: "有标注任务",
    count: projects.value.filter((project) =>
      project.kinds.includes("annotation"),
    ).length,
  },
  {
    key: "review" as const,
    label: "有质检任务",
    count: projects.value.filter((project) => project.kinds.includes("review"))
      .length,
  },
]);

const overviewMetrics = computed(() => [
  {
    key: "projects",
    label: "可参与项目",
    value: projects.value.length,
    unit: "个",
    icon: FolderOpenOutlined,
    tone: "blue",
  },
  {
    key: "annotation",
    label: "待标注样本",
    value: annotationAvailable.value,
    unit: "样本",
    icon: EditOutlined,
    tone: "blue",
  },
  {
    key: "review",
    label: "待质检样本",
    value: reviewAvailable.value,
    unit: "样本",
    icon: FileTextOutlined,
    tone: "orange",
  },
  {
    key: "done",
    label: "今日已完成",
    value: 68,
    unit: "样本",
    icon: CheckCircleOutlined,
    tone: "green",
  },
]);

function openProject(project: WorkbenchProject): void {
  selectedProjectId.value = project.id;
  drawerOpen.value = true;
}

function getAvailable(project: WorkbenchProject, kind: WorkbenchTaskKind) {
  return kind === "annotation"
    ? project.annotationAvailable
    : project.reviewAvailable;
}

function isClaimed(project: WorkbenchProject, kind: WorkbenchTaskKind) {
  return claimedTasks.value.includes(`${project.id}:${kind}`);
}

function getClaimButtonText(
  project: WorkbenchProject,
  kind: WorkbenchTaskKind,
) {
  if (isClaimed(project, kind)) return "已领取";
  if (getAvailable(project, kind) === 0) return "暂未开放";
  return kind === "annotation" ? "领取标注" : "领取质检";
}

function claimTask(kind: WorkbenchTaskKind): void {
  const project = selectedProject.value;
  if (!project || isClaimed(project, kind)) return;
  const available = getAvailable(project, kind);
  if (!available) return;

  const claimed = Math.min(available, 20);
  if (kind === "annotation") {
    project.annotationAvailable -= claimed;
    annotationAvailable.value -= claimed;
  } else {
    project.reviewAvailable -= claimed;
    reviewAvailable.value -= claimed;
  }
  claimedTasks.value = [...claimedTasks.value, `${project.id}:${kind}`];
  message.success(
    `已领取 ${claimed} 个${kind === "annotation" ? "标注" : "质检"}样本`,
  );
}

function showBuilding(messageText = "工作区建设中"): void {
  message.info(messageText);
}

function refreshProjects(): void {
  if (refreshing.value) return;
  refreshing.value = true;
  window.setTimeout(() => {
    refreshing.value = false;
    message.success("刷新成功");
  }, 400);
}
</script>

<template>
  <main class="operator-workbench">
    <section class="ow-dashboard-grid" aria-label="工作台信息">
      <article
        class="ow-panel ow-overview-block"
        aria-labelledby="work-overview-title"
      >
        <header class="ow-panel-head">
          <div>
            <h2 id="work-overview-title">我的工作概览</h2>
            <p>只统计你当前可参与或已领取的样本</p>
          </div>
        </header>
        <div class="ow-metric-grid">
          <article
            v-for="metric in overviewMetrics"
            :key="metric.key"
            data-overview-metric
            class="ow-metric-card"
          >
            <span class="ow-metric-icon" :class="`is-${metric.tone}`">
              <component :is="metric.icon" />
            </span>
            <div>
              <span>{{ metric.label }}</span>
              <strong :data-metric="metric.key">
                {{ metric.value }}<small>{{ metric.unit }}</small>
              </strong>
            </div>
          </article>
        </div>
      </article>

      <article class="ow-panel ow-current-panel">
        <header class="ow-panel-head">
          <div>
            <h2>我的任务</h2>
            <p>已领取但尚未提交的任务</p>
          </div>
          <button
            type="button"
            class="ow-link-button"
            @click="showBuilding('当前已展示全部进行中任务')"
          >
            全部任务 <ArrowRightOutlined />
          </button>
        </header>
        <div class="ow-current-list">
          <article
            v-for="task in WORKBENCH_CURRENT_TASKS"
            :key="task.id"
            class="ow-current-task"
          >
            <div class="ow-task-main">
              <div class="ow-task-project">
                <span
                  class="ow-project-dot"
                  :class="{ 'is-purple': task.progressTone === 'purple' }"
                />
                {{ task.projectName }}
              </div>
              <h3>{{ task.taskName }}</h3>
              <div class="ow-task-meta">
                <span><FileTextOutlined />{{ task.quantityText }}</span>
                <span><ClockCircleOutlined />{{ task.deadlineText }}</span>
              </div>
            </div>
            <div class="ow-progress-wrap">
              <div class="ow-progress-top">
                <span>完成进度</span><strong>{{ task.progress }}%</strong>
              </div>
              <div class="ow-progress-track">
                <div
                  class="ow-progress-fill"
                  :class="{ 'is-purple': task.progressTone === 'purple' }"
                  :style="{ width: `${task.progress}%` }"
                />
              </div>
            </div>
            <a-button class="ow-outline-button" @click="showBuilding()">
              {{ task.actionText }}
            </a-button>
          </article>
        </div>
      </article>

      <article class="ow-panel ow-announcement-panel">
        <header class="ow-panel-head">
          <div>
            <h2>公告</h2>
            <p>平台最新公告与工作安排</p>
          </div>
          <NotificationOutlined class="ow-panel-head-icon" />
        </header>
        <div class="ow-announcement-list">
          <article
            v-for="announcement in WORKBENCH_ANNOUNCEMENTS"
            :key="announcement.id"
            data-announcement
            class="ow-announcement-item"
          >
            <div class="ow-announcement-line">
              <span :class="{ 'is-pinned': announcement.pinned }">
                {{ announcement.pinned ? "置顶" : announcement.category }}
              </span>
              <h3>{{ announcement.title }}</h3>
              <time>{{ announcement.publishedAt }}</time>
            </div>
          </article>
        </div>
      </article>

      <QualityReminderCard
        class="ow-quality-panel"
        title="质检信息"
        description="待处理的质检驳回事项"
      />

      <article
        class="ow-panel ow-project-panel"
        aria-labelledby="available-projects-title"
      >
        <header class="ow-panel-head">
          <div>
            <h2 id="available-projects-title">可参与项目</h2>
            <p>项目经理已为你开放参与权限，选择任务即可开始工作</p>
          </div>
        </header>
        <div class="ow-project-content">
          <div class="ow-project-toolbar">
            <div class="ow-tabs" role="tablist" aria-label="项目筛选">
              <button
                v-for="filter in projectFilters"
                :key="filter.key"
                type="button"
                :class="{ 'is-active': activeFilter === filter.key }"
                @click="activeFilter = filter.key"
              >
                {{ filter.label }} ({{ filter.count }})
              </button>
            </div>
            <div class="ow-project-tools">
              <a-input
                v-model:value="searchInput"
                data-project-search
                allow-clear
                class="ow-project-search"
                placeholder="搜索项目名称或项目 ID"
              >
                <template #prefix><SearchOutlined /></template>
              </a-input>
              <a-button
                data-refresh-projects
                type="primary"
                :loading="refreshing"
                @click="refreshProjects"
              >
                <template #icon><ReloadOutlined /></template>
                刷新
              </a-button>
            </div>
          </div>

          <div class="ow-project-grid">
            <article
              v-for="project in visibleProjects"
              :key="project.id"
              data-project-card
              class="ow-project-card"
            >
              <header class="ow-project-head">
                <div>
                  <h3>
                    {{ project.name }}
                    <span class="ow-project-code">{{ project.code }}</span>
                  </h3>
                </div>
                <span class="ow-type-tag" :class="`is-${project.tone}`">
                  {{ project.type }}
                </span>
              </header>
              <div class="ow-project-deadline">
                <CalendarOutlined />截止日期：{{ project.deadline }}
              </div>
              <div class="ow-project-stats">
                <div>
                  <span>标注任务</span>
                  <strong v-if="project.annotationAvailable">
                    {{ project.annotationAvailable }}<small>待领取</small>
                  </strong>
                  <strong v-else>—<small>暂未开放</small></strong>
                </div>
                <div class="is-review">
                  <span>质检任务</span>
                  <strong v-if="project.reviewAvailable">
                    {{ project.reviewAvailable }}<small>待领取</small>
                  </strong>
                  <strong v-else>—<small>暂未开放</small></strong>
                </div>
              </div>
              <footer class="ow-project-footer">
                <div class="ow-project-progress">
                  <div class="ow-progress-top">
                    <span>项目整体进度</span
                    ><strong>{{ project.progress }}%</strong>
                  </div>
                  <div class="ow-progress-track">
                    <div
                      class="ow-progress-fill"
                      :class="{ 'is-purple': project.tone === 'purple' }"
                      :style="{ width: `${project.progress}%` }"
                    />
                  </div>
                </div>
                <a-button
                  type="primary"
                  :data-enter-project="project.code"
                  @click="openProject(project)"
                >
                  进入项目
                </a-button>
              </footer>
            </article>
            <a-empty
              v-if="visibleProjects.length === 0"
              class="ow-empty"
              description="没有找到匹配的项目，换个关键词试试。"
            />
          </div>
        </div>
      </article>
    </section>

    <a-drawer
      v-model:open="drawerOpen"
      :get-container="false"
      :width="420"
      :root-style="{ position: 'absolute' }"
      placement="right"
    >
      <template #title>
        <div class="ow-drawer-title">
          <strong>{{ selectedProject?.name ?? "项目任务" }}</strong>
          <span>{{ selectedProject?.code }}</span>
        </div>
      </template>
      <div v-if="selectedProject" data-project-drawer class="ow-drawer-body">
        <div class="ow-drawer-summary">
          <div>
            <span>待标注样本</span>
            <strong data-drawer-annotation>
              {{ selectedProject.annotationAvailable || "—" }}
            </strong>
          </div>
          <div>
            <span>待质检样本</span>
            <strong data-drawer-review>
              {{ selectedProject.reviewAvailable || "—" }}
            </strong>
          </div>
          <div><span>我的完成</span><strong>24</strong></div>
        </div>
        <section class="ow-drawer-section">
          <h3>选择要参与的任务</h3>
          <article v-for="kind in ['annotation', 'review']" :key="kind">
            <div>
              <strong>
                {{
                  kind === "annotation"
                    ? "标注任务 · 第 04 批"
                    : "质检任务 · 第 02 批"
                }}
              </strong>
              <span>
                {{ getAvailable(selectedProject, kind as WorkbenchTaskKind) }}
                个样本待领取 · 预计 {{ kind === "annotation" ? 2 : 1 }} 小时
              </span>
            </div>
            <a-button
              class="ow-outline-button"
              :disabled="
                !getAvailable(selectedProject, kind as WorkbenchTaskKind) ||
                isClaimed(selectedProject, kind as WorkbenchTaskKind)
              "
              @click="claimTask(kind as WorkbenchTaskKind)"
            >
              {{
                getClaimButtonText(selectedProject, kind as WorkbenchTaskKind)
              }}
            </a-button>
          </article>
        </section>
        <section class="ow-drawer-section ow-participation-note">
          <h3>参与说明</h3>
          <p>
            你可以在项目中自由领取标注或质检样本。领取后，任务会出现在“我的任务”区域，提交后自动累计到你的个人产量。
          </p>
        </section>
      </div>
    </a-drawer>
  </main>
</template>

<style scoped>
.operator-workbench {
  box-sizing: border-box;
  position: relative;
  width: 100%;
  min-width: 0;
  margin: 0;
  padding: 0 200px 24px;
  color: var(--dm-text);
}

.ow-section {
  margin-top: 26px;
}

.ow-section-heading,
.ow-panel-head,
.ow-project-toolbar,
.ow-project-head,
.ow-project-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.ow-section-heading {
  align-items: flex-end;
  margin-bottom: 13px;
}

.ow-section-heading h2,
.ow-panel-head h2 {
  color: var(--dm-text);
  font-weight: 700;
}

.ow-section-heading h2 {
  font-size: 17px;
}

.ow-section-heading p,
.ow-panel-head p {
  margin-top: 3px;
  color: var(--dm-text-3);
  font-size: 12px;
}

.ow-link-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  color: var(--dm-primary);
  background: transparent;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ow-link-button:hover {
  color: var(--dm-primary-active);
}

.ow-dashboard-grid {
  display: grid;
  grid-template-areas:
    "overview announcements"
    "current quality"
    "projects projects";
  grid-template-columns: minmax(0, 6.5fr) minmax(300px, 3.5fr);
  grid-template-rows: 190px 400px auto;
  gap: 16px;
  align-items: stretch;
}

.ow-overview-block {
  grid-area: overview;
  display: flex;
  min-width: 0;
  min-height: 0;
  align-items: center;
  padding: 20px;
}

.ow-current-panel {
  grid-area: current;
  height: 100%;
}

.ow-announcement-panel {
  grid-area: announcements;
  display: flex;
  min-height: 0;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.ow-quality-panel {
  grid-area: quality;
}

.ow-project-panel {
  grid-area: projects;
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}

.operator-workbench .ow-quality-panel {
  border: 1px solid var(--dm-border-2);
  border-radius: 10px;
  background: var(--dm-bg-container);
  box-shadow: 0 2px 10px rgb(30 52 78 / 2%);
  overflow: hidden;
  padding: 0;
}

.ow-quality-panel :deep(.qrc-heading) {
  display: flex;
  flex: 0 0 auto;
  align-items: flex-start;
  flex-direction: column;
  gap: 3px;
  margin: 0;
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--dm-border-2);
}

.ow-quality-panel :deep(.qrc-heading h2) {
  color: var(--dm-text);
  font-size: 15px;
  font-weight: 700;
  line-height: 1.4;
}

.ow-quality-panel :deep(.qrc-heading span) {
  color: var(--dm-text-3);
  font-size: 12px;
  line-height: 1.4;
}

.ow-quality-panel :deep(.qrc-card) {
  border-radius: 0;
  background: transparent;
}

.ow-project-content {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  padding: 0 18px 18px;
}

.ow-project-content .ow-project-toolbar {
  flex: 0 0 auto;
  padding-top: 12px;
}

.ow-project-content .ow-project-grid {
  padding: 1px 2px 2px;
}

.ow-overview-block .ow-panel-head {
  width: 210px;
  flex: 0 0 auto;
  align-items: flex-start;
  flex-direction: column;
  gap: 0;
  padding: 0;
  border-bottom: 0;
}

.ow-overview-block .ow-panel-head h2 {
  font-size: 32px;
  line-height: 1.25;
}

.ow-overview-block .ow-panel-head p {
  margin-top: 12px;
}

.ow-overview-block .ow-metric-grid {
  width: min(100%, 720px);
  align-items: center;
  margin-left: auto;
  margin-top: auto;
  margin-bottom: auto;
  padding: 0;
}

.ow-notice-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.ow-metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0;
}

.ow-metric-card {
  position: relative;
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 13px;
  padding: 8px 20px;
}

.ow-metric-card:not(:first-child)::before {
  position: absolute;
  top: 50%;
  left: 0;
  width: 1px;
  height: 96px;
  background: var(--dm-border-2);
  content: "";
  transform: translateY(-50%);
}

.ow-metric-card > div > span {
  color: var(--dm-text-2);
  font-size: 12px;
}

.ow-metric-card strong {
  display: block;
  margin-top: 2px;
  color: var(--dm-text);
  font-size: 25px;
  line-height: 1.15;
}

.ow-metric-card small {
  margin-left: 4px;
  color: var(--dm-text-3);
  font-size: 11px;
  font-weight: 400;
}

.ow-metric-icon {
  display: grid;
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  place-items: center;
  border-radius: 11px;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  font-size: 19px;
}

.ow-metric-icon.is-orange {
  color: #d9822b;
  background: #fff5e8;
}

.ow-metric-icon.is-green {
  color: #16a36a;
  background: #eaf8f1;
}

.ow-panel,
.ow-project-card {
  border: 1px solid var(--dm-border-2);
  border-radius: 10px;
  background: var(--dm-bg-container);
  box-shadow: 0 2px 10px rgb(30 52 78 / 2%);
}

.ow-panel-head {
  align-items: flex-start;
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--dm-border-2);
}

.ow-panel-head h2 {
  font-size: 15px;
}

.ow-current-task {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px auto;
  align-items: center;
  gap: 16px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--dm-border-2);
}

.ow-current-task:last-child {
  border-bottom: 0;
}

.ow-task-main {
  min-width: 0;
}

.ow-task-project,
.ow-task-meta,
.ow-progress-top,
.ow-project-deadline {
  color: var(--dm-text-3);
  font-size: 11px;
}

.ow-task-project,
.ow-task-meta,
.ow-task-meta span,
.ow-project-deadline {
  display: flex;
  align-items: center;
}

.ow-task-project {
  gap: 7px;
}

.ow-project-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dm-primary);
}

.ow-project-dot.is-purple,
.ow-progress-fill.is-purple {
  background: #8c6ff2;
}

.ow-task-main h3 {
  overflow: hidden;
  margin-top: 5px;
  color: var(--dm-text);
  font-size: 13px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ow-task-meta {
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 7px;
}

.ow-task-meta span {
  gap: 4px;
}

.ow-progress-wrap,
.ow-project-progress {
  min-width: 0;
}

.ow-progress-top {
  display: flex;
  justify-content: space-between;
  margin-bottom: 7px;
}

.ow-progress-top strong {
  color: var(--dm-text-2);
  font-weight: 600;
}

.ow-progress-track {
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--dm-fill-3);
}

.ow-progress-fill {
  height: 100%;
  border-radius: inherit;
  background: var(--dm-primary);
}

.ow-outline-button {
  border-color: var(--dm-primary-border);
  color: var(--dm-primary);
}

.ow-panel-head-icon {
  color: var(--dm-primary);
  font-size: 18px;
}

.ow-announcement-list {
  display: grid;
  min-height: 0;
  flex: 1;
  grid-template-rows: repeat(3, minmax(0, 1fr));
  overflow: hidden;
  padding: 0 20px;
}

.ow-announcement-item {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 0;
  padding: 4px 0;
  border-bottom: 1px solid var(--dm-border-2);
}

.ow-announcement-item:last-child {
  border-bottom: 0;
}

.ow-announcement-line {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.ow-announcement-line span {
  flex: 0 0 auto;
  padding: 2px 6px;
  border-radius: 4px;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  font-size: 10px;
}

.ow-announcement-line span.is-pinned {
  color: #d9485f;
  background: #fff1f0;
}

.ow-announcement-line time {
  flex: 0 0 auto;
  color: var(--dm-text-3);
  font-size: 10px;
}

.ow-announcement-line h3 {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  color: var(--dm-text);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ow-notice-list {
  display: grid;
  flex: 1;
  grid-template-rows: repeat(2, minmax(0, 1fr));
  padding: 4px 20px 14px;
}

.ow-notice-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 0;
  border-bottom: 1px solid var(--dm-border-2);
}

.ow-notice-item:last-child {
  border-bottom: 0;
}

.ow-notice-icon {
  display: grid;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  place-items: center;
  border-radius: 7px;
  font-size: 13px;
}

.ow-notice-icon.is-warning {
  color: #d9822b;
  background: #fff5e8;
}

.ow-notice-icon.is-info {
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}

.ow-notice-item h3 {
  font-size: 11px;
  font-weight: 600;
}

.ow-notice-item div > span {
  display: block;
  margin-top: 2px;
  color: var(--dm-text-3);
  font-size: 10px;
}

.ow-project-toolbar {
  margin-bottom: 13px;
}

.ow-project-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ow-tabs {
  display: flex;
  align-items: center;
  gap: 18px;
}

.ow-tabs button {
  position: relative;
  padding: 0 0 7px;
  border: 0;
  color: var(--dm-text-3);
  background: transparent;
  font-size: 12px;
  cursor: pointer;
}

.ow-tabs button.is-active {
  color: var(--dm-primary);
  font-weight: 650;
}

.ow-tabs button.is-active::after {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 2px;
  border-radius: 2px;
  background: var(--dm-primary);
  content: "";
}

.ow-project-search {
  width: 240px;
}

.ow-project-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.ow-project-card {
  padding: 17px 18px 16px;
  transition:
    border-color 0.16s ease,
    box-shadow 0.16s ease,
    transform 0.16s ease;
}

.ow-project-card:hover {
  border-color: var(--dm-primary-border);
  box-shadow: 0 8px 28px rgb(27 44 69 / 5%);
  transform: translateY(-1px);
}

.ow-project-head {
  align-items: flex-start;
}

.ow-project-head > div {
  min-width: 0;
}

.ow-project-head h3 {
  overflow: hidden;
  font-size: 14px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ow-project-code {
  margin-left: 8px;
  color: var(--dm-text-3);
  font-size: 11px;
  font-weight: 400;
}

.ow-project-head p {
  overflow: hidden;
  margin-top: 3px;
  color: var(--dm-text-3);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ow-type-tag {
  display: inline-flex;
  height: 22px;
  align-items: center;
  padding: 0 8px;
  border-radius: 5px;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  font-size: 10px;
}

.ow-type-tag.is-purple {
  color: #7659dc;
  background: #f0edff;
}

.ow-project-deadline {
  gap: 5px;
  margin-top: 15px;
}

.ow-project-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 15px;
}

.ow-project-stats > div {
  padding: 10px 11px;
  border-radius: 7px;
  background: var(--dm-fill-4);
}

.ow-project-stats span {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--dm-text-2);
  font-size: 10px;
}

.ow-project-stats span::before {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dm-primary);
  content: "";
}

.ow-project-stats .is-review span::before {
  background: #8c6ff2;
}

.ow-project-stats strong {
  display: block;
  margin-top: 3px;
  font-size: 18px;
  line-height: 1;
}

.ow-project-stats small {
  margin-left: 3px;
  color: var(--dm-text-3);
  font-size: 10px;
  font-weight: 400;
}

.ow-project-footer {
  margin-top: 15px;
  padding-top: 13px;
  border-top: 1px solid var(--dm-border-2);
}

.ow-project-progress {
  flex: 1;
}

.ow-empty {
  grid-column: 1 / -1;
  padding: 34px 20px;
  border: 1px dashed var(--dm-border);
  border-radius: 10px;
  background: var(--dm-bg-container);
}

.ow-drawer-title {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ow-drawer-title span {
  color: var(--dm-text-3);
  font-size: 11px;
  font-weight: 400;
}

.ow-drawer-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.ow-drawer-summary > div {
  padding: 13px 12px;
  border-radius: 8px;
  background: var(--dm-fill-4);
}

.ow-drawer-summary span {
  color: var(--dm-text-3);
  font-size: 10px;
}

.ow-drawer-summary strong {
  display: block;
  margin-top: 3px;
  font-size: 20px;
}

.ow-drawer-section {
  margin-top: 24px;
}

.ow-drawer-section > h3 {
  margin-bottom: 10px;
  font-size: 13px;
}

.ow-drawer-section > article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 0;
  border-bottom: 1px solid var(--dm-border-2);
}

.ow-drawer-section article strong,
.ow-drawer-section article span {
  display: block;
}

.ow-drawer-section article strong {
  font-size: 12px;
}

.ow-drawer-section article span,
.ow-participation-note p {
  margin-top: 3px;
  color: var(--dm-text-3);
  font-size: 11px;
}

.ow-participation-note p {
  line-height: 1.8;
}

@media (max-width: 1100px) {
  .ow-dashboard-grid {
    grid-template-columns: minmax(0, 1.3fr) minmax(280px, 0.7fr);
  }
}

@media (max-width: 820px) {
  .operator-workbench {
    padding-inline: 24px;
  }

  .ow-dashboard-grid {
    grid-template-areas:
      "overview"
      "current"
      "announcements"
      "quality"
      "projects";
    grid-template-columns: 1fr;
    grid-template-rows: auto auto auto auto auto;
  }

  .ow-metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ow-overview-block {
    align-items: stretch;
    flex-direction: column;
  }

  .ow-overview-block .ow-panel-head,
  .ow-overview-block .ow-metric-grid {
    width: 100%;
  }

  .ow-overview-block .ow-metric-grid {
    margin-top: 18px;
  }

  .ow-metric-card:nth-child(3)::before {
    display: none;
  }

  .ow-project-grid {
    grid-template-columns: 1fr 1fr;
  }

  .ow-current-task {
    grid-template-columns: 1fr auto;
  }

  .ow-current-task .ow-progress-wrap {
    grid-column: 1 / -1;
    grid-row: 2;
  }
}

@media (max-width: 640px) {
  .ow-section-heading,
  .ow-project-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }

  .ow-project-grid {
    grid-template-columns: 1fr;
  }

  .ow-project-search {
    width: 100%;
  }
}

@media (max-width: 480px) {
  .operator-workbench {
    padding-inline: 16px;
  }

  .ow-metric-grid {
    grid-template-columns: 1fr;
  }

  .ow-metric-card:not(:first-child)::before {
    top: 0;
    width: 100%;
    height: 1px;
    transform: none;
  }

  .ow-metric-card:nth-child(3)::before {
    display: block;
  }
}
</style>
