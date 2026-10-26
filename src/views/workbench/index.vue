<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef } from "vue";
import type { Component } from "vue";
import { useI18n } from "vue-i18n";
import {
  CarryOutFilled,
  CheckSquareFilled,
  FileTextFilled,
  FundFilled,
  ReloadOutlined,
} from "@ant-design/icons-vue";
import {
  collectWorkbenchPages,
  getWorkbenchAnnouncementsApi,
  getWorkbenchOverviewApi,
  getWorkbenchProjectsApi,
  getWorkbenchTasksApi,
  type WorkbenchAnnouncement,
  type WorkbenchOverview,
  type WorkbenchProject,
  type WorkbenchTask,
} from "@/api/workbench";
import WorkbenchAnnouncements from "@/views/workbench/components/WorkbenchAnnouncements.vue";
import WorkbenchClaimableProjects from "@/views/workbench/components/WorkbenchClaimableProjects.vue";
import WorkbenchTodos from "@/views/workbench/components/WorkbenchTodos.vue";

const { t } = useI18n();

/** 概览字段从左到右的展示顺序，文案按字段名翻译。 */
const OVERVIEW_FIELDS = [
  "projectCount",
  "taskCount",
  "annotationCount",
  "qualityCount",
  "todayAnnotationCount",
  "todayQualityCount",
] as const satisfies readonly (keyof WorkbenchOverview)[];

/** 指标图标与设计稿一一对应。 */
const METRIC_ICONS: Record<(typeof OVERVIEW_FIELDS)[number], Component> = {
  projectCount: FundFilled,
  taskCount: CarryOutFilled,
  annotationCount: FileTextFilled,
  qualityCount: CheckSquareFilled,
  todayAnnotationCount: FileTextFilled,
  todayQualityCount: CheckSquareFilled,
};

const overview = shallowRef<WorkbenchOverview | null>(null);
const announcements = shallowRef<WorkbenchAnnouncement[]>([]);
const todos = shallowRef<WorkbenchTask[]>([]);
const claimableProjects = shallowRef<WorkbenchProject[]>([]);
const refreshing = ref(false);
const error = ref("");
let requestSerial = 0;
let announcementSerial = 0;
let todoSerial = 0;
let claimableSerial = 0;
let active = true;

/** 补上翻译和图标，模板只做绑定。概览未返回前不补 0。 */
const metricItems = computed(() => {
  const current = overview.value;
  if (!current) return [];
  return OVERVIEW_FIELDS.map((key) => {
    const labelKey = `workbench.overview.metrics.${key}`;
    const translated = t(labelKey);
    return {
      key,
      value: current[key],
      icon: METRIC_ICONS[key],
      label: translated === labelKey ? key : translated,
    };
  });
});

/** 业务错误优先用异常消息，其余情况使用本页通用失败文案。 */
function resolveErrorMessage(reason: unknown): string {
  return reason instanceof Error && reason.message
    ? reason.message
    : t("workbench.feedback.loadFailed");
}

/**
 * 读取工作概览。
 * 首次进入保留空结果但不挡整页；刷新不清空已有指标，只让按钮转圈。
 * 序号更小的响应直接丢弃，避免连续点击时旧结果覆盖新结果。
 */
async function loadOverview(manual = false) {
  const requestId = ++requestSerial;
  error.value = "";
  // 手动刷新才占用按钮，避免进入页面时按钮空转。
  if (manual) refreshing.value = true;
  try {
    const result = await getWorkbenchOverviewApi();
    // 页面已离开或已有更新的请求时，丢弃本次结果。
    if (!active || requestId !== requestSerial) return;
    overview.value = result;
  } catch (reason) {
    // 过期请求的失败也不覆盖当前错误提示。
    if (!active || requestId !== requestSerial) return;
    error.value = resolveErrorMessage(reason);
  } finally {
    if (active && requestId === requestSerial) refreshing.value = false;
  }
}

/**
 * 读取公告列表。
 * 失败时清空，公告条随空列表隐藏，不影响概览数字。
 * 序号更小的响应直接丢弃。
 */
async function loadAnnouncements() {
  const requestId = ++announcementSerial;
  try {
    const result = await getWorkbenchAnnouncementsApi();
    // 页面已离开或已有更新的请求时，保留当前公告。
    if (!active || requestId !== announcementSerial) return;
    announcements.value = result.list;
  } catch {
    // 只清空最新一次失败的结果，旧请求不能把刚加载成功的公告清掉。
    if (!active || requestId !== announcementSerial) return;
    announcements.value = [];
  }
}

/**
 * 读取待办列表。
 * 失败时清空，列表显示空状态，不影响概览和公告。
 * 序号更小的响应直接丢弃。
 */
async function loadTodos() {
  const requestId = ++todoSerial;
  try {
    // 待办没有分页器，按最大页大小把各页拼成完整列表后再做页签筛选。
    const items = await collectWorkbenchPages((pageNo, pageSize) =>
      getWorkbenchTasksApi({ pageNo, pageSize }),
    );
    // 页面已离开或已有更新的请求时，保留当前待办。
    if (!active || requestId !== todoSerial) return;
    todos.value = items;
  } catch (reason) {
    // 只清空最新一次失败的结果，旧请求不能把刚加载成功的待办清掉。
    if (!active || requestId !== todoSerial) return;
    todos.value = [];
    // 失败和真正没有待办要能区分，页头沿用同一条错误提示。
    error.value = resolveErrorMessage(reason);
  }
}

/**
 * 读取可领取项目。
 * 失败时清空，模块显示空状态，不影响概览、公告和待办。
 * 序号更小的响应直接丢弃。
 */
async function loadClaimableProjects() {
  const requestId = ++claimableSerial;
  try {
    // 项目区没有分页器，先取完各页，搜索和页签再在这份全量上筛选。
    const items = await collectWorkbenchPages((pageNo, pageSize) =>
      getWorkbenchProjectsApi({ pageNo, pageSize }),
    );
    // 页面已离开或已有更新的请求时，保留当前项目。
    if (!active || requestId !== claimableSerial) return;
    claimableProjects.value = items;
  } catch (reason) {
    // 只清空最新一次失败的结果，旧请求不能把刚加载成功的项目清掉。
    if (!active || requestId !== claimableSerial) return;
    claimableProjects.value = [];
    // 失败和真正没有项目要能区分，页头沿用同一条错误提示。
    error.value = resolveErrorMessage(reason);
  }
}

/** 重新请求概览、待办和可领取项目，并重读公告静态数据。上一次概览尚未结束时不再叠一次请求。 */
function handleRefresh() {
  if (refreshing.value) return;
  void loadOverview(true);
  void loadAnnouncements();
  void loadTodos();
  void loadClaimableProjects();
}

void loadOverview();
void loadAnnouncements();
void loadTodos();
void loadClaimableProjects();

// 页面离开后丢弃迟到结果，避免写已卸载的状态。
onScopeDispose(() => {
  active = false;
  requestSerial += 1;
  announcementSerial += 1;
  todoSerial += 1;
  claimableSerial += 1;
});
</script>

<template>
  <div class="workbench-page">
    <header class="wb-header flex-wrap">
      <h1 class="wb-title font-xxl">{{ $t("workbench.title") }}</h1>
      <a-button type="primary" :loading="refreshing" @click="handleRefresh">
        <template #icon><ReloadOutlined /></template>
        {{ $t("workbench.refresh") }}
      </a-button>
    </header>
    <a-alert
      v-if="error"
      class="m-x-24 m-b-16"
      type="error"
      show-icon
      :message="error"
    />
    <div v-if="announcements.length" class="wb-announcements">
      <WorkbenchAnnouncements :items="announcements" />
    </div>
    <section class="wb-section" :aria-label="$t('workbench.overview.title')">
      <div class="wb-heading">
        <h2 class="font-xl">{{ $t("workbench.overview.title") }}</h2>
        <span class="font-xs">{{ $t("workbench.overview.subtitle") }}</span>
      </div>
      <!-- 概览从未成功返回时居中空状态；已有数据则继续展示指标。 -->
      <div v-if="!metricItems.length" class="wb-empty">
        <a-empty :description="$t('workbench.overview.empty')" />
      </div>
      <ul v-else class="wb-metrics">
        <li v-for="item in metricItems" :key="item.key" class="wb-metric">
          <span class="wb-metric-icon font-xl" aria-hidden="true">
            <component :is="item.icon" />
          </span>
          <span class="wb-metric-copy">
            <span class="wb-metric-label font-xs">{{ item.label }}</span>
            <span class="wb-metric-value font-xl">{{ item.value }}</span>
          </span>
        </li>
      </ul>
    </section>
    <section class="wb-section" :aria-label="$t('workbench.todos.title')">
      <div class="wb-heading">
        <h2 class="font-xl">{{ $t("workbench.todos.title") }}</h2>
      </div>
      <WorkbenchTodos :items="todos" />
    </section>
    <section class="wb-section" :aria-label="$t('workbench.claimable.title')">
      <div class="wb-heading">
        <h2 class="font-xl">{{ $t("workbench.claimable.title") }}</h2>
        <span class="font-xs">{{ $t("workbench.claimable.subtitle") }}</span>
      </div>
      <WorkbenchClaimableProjects :items="claimableProjects" />
    </section>
  </div>
</template>

<style scoped lang="less">
.workbench-page {
  width: 100%;
  max-width: 1520px;
  margin: 0 auto;
  min-height: 100%;
  padding-bottom: 32px;
}

.wb-header {
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  min-height: 72px;
  margin-top: 40px;
  margin-bottom: 10px;
  padding: 0 24px;
}

.wb-title {
  margin: 0;
  color: var(--dm-text);
  line-height: 32px;
}

.wb-announcements {
  padding: 12px 24px 0;
}

.wb-section {
  padding: 12px 24px;
}

.wb-heading {
  display: flex;
  gap: 14px;
  align-items: baseline;
  margin-bottom: 18px;
}

.wb-heading h2 {
  margin: 0;
  color: var(--dm-text);
}

.wb-heading span {
  color: var(--dm-text-3);
}

.wb-metrics {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  margin: 0;
  padding: 48px 24px;
  list-style: none;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

/* 与指标卡片同高，空状态在卡片内水平、垂直居中。 */
.wb-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 156px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.wb-empty :deep(.ant-empty) {
  margin-inline: 0;
}

.wb-metric {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  min-width: 0;
  padding: 8px 12px;
}

.wb-metric + .wb-metric::before {
  content: "";
  position: absolute;
  top: 8px;
  bottom: 8px;
  left: 0;
  width: 1px;
  background: var(--dm-border-2);
}

.wb-metric-icon {
  display: grid;
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  place-items: center;
  border-radius: 50%;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}

.wb-metric-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 6px;
}

.wb-metric-label {
  color: var(--dm-text);
  line-height: 20px;
}

.wb-metric-value {
  color: var(--dm-text);
  font-size: 0.22rem;
  line-height: 28px;
}

@media (max-width: 1200px) {
  .wb-metrics {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    row-gap: 16px;
  }

  .wb-metric:nth-child(3n + 1)::before {
    display: none;
  }
}

@media (max-width: 720px) {
  .wb-header {
    align-items: flex-start;
    flex-direction: column;
    padding: 16px;
  }

  .wb-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .wb-metric:nth-child(3n + 1)::before {
    display: block;
  }

  .wb-metric:nth-child(2n + 1)::before {
    display: none;
  }
}
</style>
