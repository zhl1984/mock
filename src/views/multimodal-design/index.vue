<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { onBeforeRouteLeave, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import type { SelectValue } from "ant-design-vue/es/select";
import {
  ExperimentOutlined,
  ArrowLeftOutlined,
  CheckCircleOutlined,
  DeploymentUnitOutlined,
} from "@ant-design/icons-vue";
import ConfigurationPanel from "./components/ConfigurationPanel.vue";
import TasksPanel from "./components/TasksPanel.vue";
import ReviewWorkbench from "./components/ReviewWorkbench.vue";
import ResultSetsPanel from "./components/ResultSetsPanel.vue";
import { useMultimodalDesign } from "./useMultimodalDesign";
import type { DesignAction } from "@/api/multimodal-design";
const { t } = useI18n();
const router = useRouter();
const { state, loading, busy, error, conflict, load, dispatch, exportResult } =
  useMultimodalDesign();
const initialTab = router.currentRoute.value.query.tab;
const tab = ref(
    typeof initialTab === "string" &&
      ["config", "tasks", "review", "results"].includes(initialTab)
      ? initialTab
      : "config",
  ),
  selectedBatchId = ref("");
// 只记录当前工作台是否有草稿，不复制业务样本或建立跨批次缓存。
const dirtyBatchId = ref("");
const batchSelectionLocked = computed(
  () => busy.value || Boolean(dirtyBatchId.value),
);
const availableBatches = computed(
  () =>
    state.value?.batches.filter((batch) =>
      ["review", "rework", "published"].includes(batch.status),
    ) ?? [],
);
const selectedBatch = computed(
  () =>
    availableBatches.value.find(
      (batch) => batch.id === selectedBatchId.value,
    ) ??
    availableBatches.value[0] ??
    null,
);
const reviewCount = computed(
  () =>
    state.value?.batches.filter((batch) => batch.status === "review").length ??
    0,
);
/**
 * 接收工作台草稿状态，保存回传或明确放弃后解除本批次门禁。
 * 记录仅包含批次 ID，不复制样本或多份草稿。
 * 旧组件的干净事件只能清除其自身的归属。
 */
function handleDirtyChange(change: { batchId: string; dirty: boolean }): void {
  // 另一个干净工作台的初始化不能清除仍归属原批次的草稿记录。
  if (change.dirty) dirtyBatchId.value = change.batchId;
  else if (dirtyBatchId.value === change.batchId) dirtyBatchId.value = "";
}
/**
 * 提示返回现有工作台保存或明确放弃，不自动保存或隐式删除输入。
 * 提示用于被拦截的程序事件与重载入口。
 * 可见警告同时提供返回入口，用户无需猜测草稿位置。
 */
function warnUnsaved(): void {
  message.warning(t("multimodal.unsavedBlocked"));
}
/**
 * 批次入口固定任务身份；跨标签允许保留草稿，但不能切换其归属。
 * 同批次入口仍然可用，方便从任务列表返回。
 * 选择其他批次前必须在工作台保存或使用明确放弃按钮。
 */
function handleOpen(id: string): void {
  // 同一批次的返回入口仍可用，让用户随时完成保存或放弃。
  if (dirtyBatchId.value && id !== dirtyBatchId.value) {
    warnUnsaved();
    return;
  }
  selectedBatchId.value = id;
  tab.value = "review";
}
/**
 * 下拉只接收单个批次 ID，与任务卡片共用同一切换门禁。
 * 下拉显示实际选中批次，而不是初始空字符串。
 * 这里只改变浏览选择，不触发审核或保存请求。
 */
function handleBatchChange(value: SelectValue): void {
  if (typeof value !== "string" || busy.value) return;
  // 下拉不改变当前标签，只在无草稿时更新稳定选择。
  if (dirtyBatchId.value && value !== dirtyBatchId.value) {
    warnUnsaved();
    return;
  }
  selectedBatchId.value = value;
}
/**
 * 全局提示提供回到草稿的入口，明确放弃仍使用工作台现有按钮。
 * 返回保留当前帧的全部语义、对象、范围与预览。
 * 没有草稿时不替用户猜测应该进入哪个批次。
 */
function handleReturnToDraft(): void {
  if (dirtyBatchId.value) handleOpen(dirtyBatchId.value);
}
/**
 * 冲突恢复和加载重试仍走既有 load，重载前必须先处理当前草稿。
 * 重载会卸载工作台，因此与路由切换采用相同的草稿边界。
 * 门禁解除后沿用原有全局冲突恢复逻辑。
 */
async function handleReload(): Promise<void> {
  if (dirtyBatchId.value) {
    warnUnsaved();
    return;
  }
  await load();
}
/**
 * 创建后定位生成任务；提交后仍留在列表供用户明确选择要审核的批次。
 * 显式保存是脏批次唯一允许的写入动作。
 * 其他批次的动作可继续执行，不阻断独立任务。
 */
async function handleAction(action: DesignAction): Promise<void> {
  // 仅工作台自身的显式保存可操作脏批次，其他外部写入必须先处理草稿。
  if (
    "batchId" in action &&
    action.batchId === dirtyBatchId.value &&
    action.type !== "edit-sample"
  ) {
    warnUnsaved();
    return;
  }
  await dispatch(action);
  if (action.type === "create-batch") tab.value = "tasks";
}
/**
 * 返回现有项目入口，不改变原项目列表或登录路由。
 * 实际离页由路由门禁统一确认，避免按钮路径绕过保护。
 * 取消离页后保持当前组件和草稿挂载。
 */
function handleBack(): void {
  void router.push({ name: "project-management" });
}
// 路由离开是明确的丢弃确认；取消后原组件与草稿保持挂载。
// 标签切换不触发此确认，也不会清除未保存内容。
onBeforeRouteLeave(() => {
  if (!dirtyBatchId.value) return true;
  return window.confirm(t("multimodal.unsavedLeaveConfirm"));
});
</script>
<template>
  <div class="multimodal-design-page flex-column gap-20">
    <header class="mdp-header flex-between gap-16 flex-wrap">
      <div class="items-center gap-16">
        <div class="mdp-emblem flex-center"><ExperimentOutlined /></div>
        <div>
          <div class="items-center gap-12 flex-wrap">
            <h1 class="font-xxl m-0">{{ t("multimodal.title") }}</h1>
            <a-tag color="blue">{{ t("multimodal.design") }}</a-tag>
          </div>
          <p class="mdp-secondary m-t-6 m-b-0">
            {{ t("multimodal.subtitle") }}
          </p>
        </div>
      </div>
      <a-button @click="handleBack"
        ><ArrowLeftOutlined />{{ t("multimodal.back") }}</a-button
      >
    </header>
    <a-alert type="info" show-icon :message="t('multimodal.notice')" />
    <a-alert
      v-if="router.currentRoute.value.query.fromDataset"
      type="warning"
      show-icon
      :message="t('multimodal.detachedDataset')"
    />
    <a-alert
      v-if="conflict"
      type="warning"
      show-icon
      :message="t('multimodal.errors.conflict')"
      ><template #action
        ><a-button @click="handleReload">{{
          t("multimodal.retry")
        }}</a-button></template
      ></a-alert
    >
    <a-alert
      v-if="dirtyBatchId"
      type="warning"
      show-icon
      :message="t('multimodal.unsavedDraft')"
    >
      <template #action
        ><a-button @click="handleReturnToDraft">{{
          t("multimodal.returnToDraft")
        }}</a-button></template
      >
    </a-alert>
    <a-spin v-if="loading" :tip="t('multimodal.loading')" class="pd-32" />
    <a-result v-else-if="error" status="error" :title="error"
      ><template #extra
        ><a-button type="primary" @click="handleReload">{{
          t("multimodal.retry")
        }}</a-button></template
      ></a-result
    >
    <template v-else-if="state">
      <div class="mdp-stats">
        <div class="mdp-stat pd-20">
          <span class="mdp-secondary">{{
            t("multimodal.version", { version: state.configVersion })
          }}</span
          ><strong class="font-lg">{{ state.config.projectName }}</strong>
        </div>
        <div class="mdp-stat pd-20">
          <span class="mdp-secondary"
            ><DeploymentUnitOutlined /> {{ t("multimodal.tasksCount") }}</span
          ><strong class="font-xxl">{{ state.batches.length }}</strong>
        </div>
        <div class="mdp-stat pd-20">
          <span class="mdp-secondary">{{ t("multimodal.reviewCount") }}</span
          ><strong class="font-xxl">{{ reviewCount }}</strong>
        </div>
        <div class="mdp-stat pd-20">
          <span class="mdp-secondary"
            ><CheckCircleOutlined /> {{ t("multimodal.publishedCount") }}</span
          ><strong class="font-xxl">{{ state.published.length }}</strong>
        </div>
      </div>
      <section class="mdp-content pd-x-24 pd-b-24">
        <a-tabs
          v-model:active-key="tab"
          class="mdp-tabs"
          :destroy-inactive-tab-pane="false"
        >
          <a-tab-pane
            key="config"
            class="mdp-config-pane"
            :tab="t('multimodal.tabs.config')"
            ><ConfigurationPanel
              :state="state"
              :busy="busy"
              @action="handleAction"
          /></a-tab-pane>
          <a-tab-pane key="tasks" :tab="t('multimodal.tabs.tasks')"
            ><TasksPanel
              :state="state"
              :busy="busy"
              :dirty-batch-id="dirtyBatchId"
              @action="handleAction"
              @open="handleOpen"
          /></a-tab-pane>
          <a-tab-pane key="review" :tab="t('multimodal.tabs.review')">
            <a-select
              v-if="availableBatches.length"
              :value="selectedBatch?.id"
              :disabled="batchSelectionLocked"
              class="mdp-batch-select m-b-16"
              :placeholder="t('multimodal.tasks.batch')"
              @change="handleBatchChange"
              ><a-select-option
                v-for="batch in availableBatches"
                :key="batch.id"
                :value="batch.id"
                >{{ batch.name }} ·
                {{ t(`multimodal.status.${batch.status}`) }}</a-select-option
              ></a-select
            >
            <ReviewWorkbench
              :state="state"
              :batch="selectedBatch"
              :busy="busy"
              @dirty-change="handleDirtyChange"
              @action="handleAction"
            />
          </a-tab-pane>
          <a-tab-pane key="results" :tab="t('multimodal.tabs.results')"
            ><ResultSetsPanel
              :state="state"
              :busy="busy"
              @export="exportResult"
          /></a-tab-pane>
        </a-tabs>
      </section>
    </template>
  </div>
</template>
<style scoped>
/* 业务页保留主布局，卡片与令牌共用平台浅深主题。 */
.multimodal-design-page {
  height: 100%;
  min-height: 0;
  overflow: hidden;
  color: var(--dm-text);
  padding: 4px;
}
/* 路由根同时带有主布局类，明确覆盖其默认滚动和高度，避免样式注入顺序影响。 */
.multimodal-design-page.main-layout__page {
  height: 0;
  min-height: 0;
  overflow: hidden;
}
.mdp-emblem {
  width: 52px;
  height: 52px;
  border-radius: 12px;
  background: var(--dm-primary-bg);
  color: var(--dm-primary);
  font-size: 0.24rem;
}
.mdp-secondary {
  color: var(--dm-text-3);
}
.mdp-stats {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1fr;
  gap: 16px;
}
.mdp-stat {
  display: flex;
  flex-direction: column;
  gap: 12px;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  background: var(--dm-bg-container);
  min-width: 0;
}
.mdp-stat strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 内容卡片占用主布局剩余高度，避免配置壳按整张长表单无限撑开。 */
.mdp-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-radius: 8px;
  border: 1px solid var(--dm-border);
}
/* 标签头不滚动，活动面板独立取得余下高度。 */
.mdp-tabs {
  flex: 1;
  height: 0;
  min-height: 0;
}
.multimodal-design-page > :deep(.ant-alert),
.mdp-header,
.mdp-stats {
  flex-shrink: 0;
}
.mdp-tabs :deep(.ant-tabs-content-holder) {
  flex: 1 1 0;
  height: 0;
  min-height: 0;
  overflow: hidden;
}
.mdp-tabs :deep(.ant-tabs-content) {
  height: 100%;
}
/* 任务、审核和结果面板各自滚动；配置页的滚动只交给已有表单壳。 */
.mdp-tabs :deep(.ant-tabs-tabpane) {
  height: 100%;
  min-height: 0;
  overflow: auto;
}
.mdp-tabs :deep(.mdp-config-pane) {
  overflow: hidden;
}
.mdp-batch-select {
  width: min(100%, 480px);
}
@media (max-width: 900px) {
  .mdp-stats {
    grid-template-columns: 1fr 1fr;
  }
}
@media (max-width: 520px) {
  .mdp-content {
    padding-left: 12px;
    padding-right: 12px;
  }
  .mdp-stats {
    gap: 8px;
  }
  .mdp-stat {
    padding: 12px;
  }
}
</style>
