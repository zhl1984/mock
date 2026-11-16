<script setup lang="ts">
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { computed, ref, watch } from "vue";

import { DeleteOutlined, FileZipOutlined } from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";

import { useUpload, type UploadTask } from "@/composables/upload";
import { formatDateTime } from "@/utils/format";

defineOptions({ name: "UploadTasksModal" });

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ "update:open": [open: boolean] }>();

const { t } = useI18n();
const {
  cancel,
  deleteRecord,
  loadingRecords,
  pauseResume,
  refreshRecords,
  retry,
  tasks,
} = useUpload();
const operatingIds = ref<number[]>([]);
const statusKeys: Record<UploadTask["status"], string> = {
  queued: "queued",
  uploading: "uploading",
  waitingNetwork: "waitingNetwork",
  recovering: "recovering",
  paused: "paused",
  completing: "completing",
  starting: "starting",
  ready: "ready",
  cancelled: "cancelled",
  failed: "failed",
};
const progressLabelKeys: Record<UploadTask["status"], string> = {
  queued: "waitingFile",
  uploading: "uploadFile",
  waitingNetwork: "waitingNetwork",
  recovering: "recovering",
  paused: "uploadFile",
  completing: "completing",
  starting: "starting",
  ready: "completedFile",
  cancelled: "cancelledFile",
  failed: "uploadFile",
};
const hasTasks = computed(() => tasks.value.length > 0);

/** 打开面板时刷新服务端记录，本地实时任务仍优先覆盖同一 importId。 */
watch(
  () => props.open,
  (open) => {
    if (open) void refreshRecords().catch(handleRefreshError);
  },
);

/** 将任务状态转换为国际化文案。 */
function getStatusText(status: UploadTask["status"]): string {
  return t(`header.upload.status.${statusKeys[status]}`);
}

/** 获取进度条上方的阶段说明。 */
function getProgressLabel(status: UploadTask["status"]): string {
  return t(`header.upload.progress.${progressLabelKeys[status]}`);
}

/** 根据任务状态提供 Ant Progress 的视觉状态。 */
function getProgressStatus(
  status: UploadTask["status"],
): "exception" | "normal" | "success" {
  if (status === "failed") return "exception";
  if (status === "ready") return "success";
  return "normal";
}

/** 判断某个操作是否正在请求，防止用户重复点击。 */
function isOperating(importId: number): boolean {
  return operatingIds.value.includes(importId);
}

/** 判断任务是否存在需要展示的文字操作，避免空操作区撑高卡片。 */
function hasTaskActions(task: UploadTask): boolean {
  return (
    task.status === "paused" ||
    (task.status === "failed" && !task.canDelete) ||
    task.canCancel
  );
}

/** 在任务级请求期间维护稳定 loading 状态。 */
async function runTaskOperation(
  importId: number,
  operation: () => Promise<void>,
): Promise<void> {
  if (isOperating(importId)) return;
  operatingIds.value = [...operatingIds.value, importId];
  try {
    await operation();
  } finally {
    operatingIds.value = operatingIds.value.filter((id) => id !== importId);
  }
}

/** 服务端上传记录刷新失败时保留当前列表并提示。 */
function handleRefreshError(): void {
  message.error(t("header.upload.feedback.loadFailed"));
}

/** 重试失败任务，start 失败时由管理器只重试 start。 */
async function handleRetry(task: UploadTask): Promise<void> {
  try {
    await runTaskOperation(task.importId, () => retry(task.importId));
  } catch {
    message.error(t("header.upload.feedback.retryFailed"));
  }
}

/** 用户确认后取消上传；该操作是唯一允许调用后端 abort 的 UI 入口。 */
function handleCancel(task: UploadTask): void {
  Modal.confirm({
    title: t("header.upload.cancel.title"),
    content: t("header.upload.cancel.description", {
      name: task.datasetName,
    }),
    okText: t("header.upload.actions.cancel"),
    okButtonProps: { danger: true },
    cancelText: t("common.cancel"),
    async onOk() {
      await runTaskOperation(task.importId, () => cancel(task.importId));
    },
  });
}

/** 删除终态上传历史，仅隐藏记录，不删除对应数据集。 */
function handleDelete(task: UploadTask): void {
  Modal.confirm({
    class: "app-delete-confirm",
    okType: "primary",
    title: t("header.upload.delete.title"),
    content: t("header.upload.delete.description"),
    okText: t("common.confirmAction"),
    okButtonProps: { danger: true },
    cancelText: t("common.cancel"),
    async onOk() {
      await runTaskOperation(task.importId, () => deleteRecord(task.importId));
    },
  });
}

/** 关闭抽屉但不改变全局上传任务。 */
function handleClose(): void {
  emit("update:open", false);
}
</script>

<template>
  <a-drawer
    :open="open"
    :title="t('header.upload.title')"
    :width="420"
    placement="right"
    root-class-name="upload-tasks-drawer"
    @close="handleClose"
  >
    <a-spin class="utd-loading" :spinning="loadingRecords">
      <a-empty
        v-if="!hasTasks"
        class="utd-empty"
        :description="t('header.upload.empty')"
      />
      <div v-else class="upload-tasks flex flex-column gap-12">
        <article
          v-for="task in tasks"
          :key="task.id"
          class="upload-tasks__card"
        >
          <div class="upload-tasks__header">
            <div class="upload-tasks__file-icon flex-center">
              <FileZipOutlined />
            </div>
            <div class="upload-tasks__identity">
              <div class="upload-tasks__name font-base">
                {{ task.datasetName }}
              </div>
              <div class="upload-tasks__filename font-sm m-t-4">
                {{ task.fileName }}
              </div>
            </div>
            <a-tag
              :class="[
                'upload-tasks__status',
                `upload-tasks__status--${task.status}`,
              ]"
            >
              {{ getStatusText(task.status) }}
            </a-tag>
            <a-tooltip
              v-if="task.canDelete"
              :title="t('header.upload.actions.delete')"
            >
              <a-button
                danger
                type="text"
                :aria-label="t('header.upload.actions.delete')"
                :loading="isOperating(task.importId)"
                @click="handleDelete(task)"
              >
                <DeleteOutlined />
              </a-button>
            </a-tooltip>
          </div>

          <div class="upload-tasks__progress m-t-12">
            <div class="upload-tasks__progress-meta font-sm flex-between">
              <span>{{ getProgressLabel(task.status) }}</span>
              <span>{{
                task.percent === null ? DEFAULT_EMPTY_TEXT : `${task.percent}%`
              }}</span>
            </div>
            <a-progress
              class="m-t-8"
              :percent="task.percent ?? 0"
              :show-info="false"
              :status="getProgressStatus(task.status)"
              size="small"
            />
          </div>

          <div v-if="task.error" class="upload-tasks__error font-sm m-t-8">
            {{ task.error }}
          </div>

          <div v-if="hasTaskActions(task)" class="upload-tasks__actions m-t-8">
            <a-button
              v-if="task.status === 'paused'"
              type="link"
              size="small"
              @click="pauseResume(task.importId)"
            >
              {{ t("header.upload.actions.resume") }}
            </a-button>
            <a-button
              v-else-if="task.status === 'failed' && !task.canDelete"
              type="link"
              size="small"
              :loading="isOperating(task.importId)"
              @click="handleRetry(task)"
            >
              {{ t("header.upload.actions.retry") }}
            </a-button>
            <a-button
              v-if="task.canCancel"
              danger
              type="link"
              size="small"
              :loading="isOperating(task.importId)"
              @click="handleCancel(task)"
            >
              {{ t("header.upload.actions.cancel") }}
            </a-button>
          </div>

          <div class="upload-tasks__time font-xs m-t-12">
            <span>
              {{ t("header.upload.submittedAt") }}
              {{ formatDateTime(task.submittedAt, "MM/DD HH:mm") }}
              <template v-if="task.finishedAt">
                · {{ t("header.upload.finishedAt") }}
                {{ formatDateTime(task.finishedAt, "MM/DD HH:mm") }}
              </template>
            </span>
          </div>
        </article>
      </div>
    </a-spin>
  </a-drawer>
</template>

<style scoped lang="less">
.upload-tasks {
  min-height: 100%;
}

.upload-tasks__card {
  padding: 20px;
  border: 1px solid var(--dm-border-2);
  border-radius: 10px;
  background: var(--dm-bg-container);
}

.upload-tasks__header {
  display: grid;
  align-items: start;
  column-gap: 8px;
  grid-template-columns: 44px minmax(0, 1fr) auto auto;
}

.upload-tasks__header > :deep(.ant-btn) {
  width: 24px;
  height: 24px;
  padding: 0;
}

.upload-tasks__file-icon {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: var(--dm-info-bg);
  color: var(--dm-primary);
}

.upload-tasks__identity {
  min-width: 0;
}

.upload-tasks__name {
  color: var(--dm-text);
  font-weight: 600;
  line-height: 22px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.upload-tasks__filename {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.upload-tasks__filename,
.upload-tasks__progress-meta {
  color: var(--dm-text-2);
}

.upload-tasks__status {
  height: 22px;
  margin-inline-end: 0;
  border-radius: 6px;
  line-height: 20px;
}

.upload-tasks__status--uploading,
.upload-tasks__status--waitingNetwork,
.upload-tasks__status--recovering,
.upload-tasks__status--completing,
.upload-tasks__status--starting {
  border-color: var(--dm-primary-border);
  background: var(--dm-info-bg);
  color: var(--dm-primary);
}

.upload-tasks__status--ready {
  border-color: var(--dm-success-border);
  background: var(--dm-success-bg);
  color: var(--dm-success);
}

.upload-tasks__status--failed {
  border-color: var(--dm-error-border);
  background: var(--dm-error-bg);
  color: var(--dm-error);
}

.upload-tasks__error {
  color: var(--dm-error);
}

.upload-tasks__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.upload-tasks__actions :deep(.ant-btn) {
  height: auto;
  padding: 0;
}

.upload-tasks__time {
  color: var(--dm-text-3);
}
</style>

<style lang="less">
.upload-tasks-drawer .ant-drawer-header {
  padding: 20px;
  border-bottom: 0;
}

.upload-tasks-drawer .ant-drawer-body {
  padding: 20px;
  background: var(--dm-bg-layout);
}

.upload-tasks-drawer .utd-loading,
.upload-tasks-drawer .utd-loading > .ant-spin-container {
  height: 100%;
}

.upload-tasks-drawer .utd-empty {
  display: flex;
  height: 100%;
  margin: 0;
  align-items: center;
  flex-direction: column;
  justify-content: center;
}
</style>
