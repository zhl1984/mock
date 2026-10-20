<script setup lang="ts">
import {
  ClockCircleOutlined,
  DeleteOutlined,
  FileZipOutlined,
} from "@ant-design/icons-vue";
import { Modal, message } from "ant-design-vue";
import dayjs from "dayjs";
import { useI18n } from "vue-i18n";
import { useUploadTaskMockStore } from "@/stores/upload-task-mock";

defineProps<{ open: boolean }>();
const emit = defineEmits<{ (e: "update:open", value: boolean): void }>();
const { t } = useI18n();
const store = useUploadTaskMockStore();

/** 状态到标签颜色的映射，与设计稿的语义配色一致。 */
const STATUS_COLORS: Record<string, string> = {
  pending: "default",
  uploading: "processing",
  completed: "success",
  upload_failed: "error",
  cancelled: "default",
};

/** 仅终态任务提供删除入口。 */
function isTerminal(status: string): boolean {
  return (
    status === "completed" ||
    status === "upload_failed" ||
    status === "cancelled"
  );
}

/** 将任务时间格式化为设计稿的"月-日 时:分"展示。 */
function formatTime(value: string): string {
  return dayjs(value).format("MM-DD HH:mm");
}

/** 删除任务记录前进行二次确认，确认后从列表移除并提示。 */
function handleDelete(task: { key: string; datasetName: string }): void {
  Modal.confirm({
    title: t("datasetManagement.uploadTask.deleteTitle"),
    content: t("datasetManagement.uploadTask.deleteConfirm", {
      name: task.datasetName,
    }),
    okText: t("datasetManagement.uploadTask.delete"),
    cancelText: t("common.cancel"),
    okButtonProps: { danger: true },
    centered: true,
    onOk: async () => {
      try {
        await store.deleteTask(task.key);
        message.success(t("datasetManagement.uploadTask.deleteSuccess"));
      } catch (error) {
        message.error(t("common.mockSaveFailed"));
        throw error;
      }
    },
  });
}

/** 仅在任务取消状态持久化成功后更新卡片；失败保留原任务。 */
async function handleCancel(key: string): Promise<void> {
  try {
    await store.cancelTask(key);
  } catch {
    message.error(t("common.mockSaveFailed"));
  }
}
</script>

<template>
  <a-drawer
    class="upload-task-drawer"
    :open="open"
    :width="480"
    :title="t('datasetManagement.uploadTask.title')"
    @close="emit('update:open', false)"
  >
    <a-spin v-if="store.loading" />
    <a-alert
      v-else-if="store.loadError"
      type="error"
      show-icon
      :message="t('common.mockLoadFailed')"
    />
    <a-empty
      v-else-if="store.sortedTasks.length === 0"
      :description="t('datasetManagement.uploadTask.empty')"
    />
    <div v-else class="utd-list">
      <div v-for="task in store.sortedTasks" :key="task.key" class="utd-item">
        <div class="utd-item-head">
          <span class="utd-item-icon" aria-hidden="true">
            <FileZipOutlined />
          </span>
          <div class="utd-item-title">
            <span class="utd-item-name" :title="task.datasetName">{{
              task.datasetName
            }}</span>
            <span class="utd-item-file" :title="task.fileName">{{
              task.fileName
            }}</span>
          </div>
          <div class="utd-item-actions">
            <a-tag :color="STATUS_COLORS[task.status]">{{
              t(`datasetManagement.uploadTask.status.${task.status}`)
            }}</a-tag>
            <a-tooltip
              v-if="isTerminal(task.status)"
              :title="t('datasetManagement.uploadTask.delete')"
            >
              <a-button
                type="text"
                :disabled="store.saving"
                danger
                size="small"
                :aria-label="t('datasetManagement.uploadTask.delete')"
                @click="handleDelete(task)"
              >
                <DeleteOutlined />
              </a-button>
            </a-tooltip>
          </div>
        </div>
        <div class="utd-item-meta">
          <span>{{
            t(`datasetManagement.uploadTask.stage.${task.stage}`)
          }}</span>
          <span>{{ task.progress }}%</span>
        </div>
        <a-progress
          class="utd-item-progress"
          :percent="task.progress"
          :status="
            task.status === 'upload_failed'
              ? 'exception'
              : task.status === 'completed'
                ? 'success'
                : task.status === 'cancelled'
                  ? 'normal'
                  : 'active'
          "
          :show-info="false"
        />
        <p v-if="task.errorMessage" class="utd-item-error">
          {{ task.errorMessage }}
        </p>
        <div
          v-if="task.status === 'pending' || task.status === 'uploading'"
          class="utd-item-controls"
        >
          <a-button
            type="link"
            :disabled="store.saving"
            danger
            size="small"
            @click="handleCancel(task.key)"
            >{{ t("datasetManagement.uploadTask.cancel") }}</a-button
          >
        </div>
        <div class="utd-item-time">
          <ClockCircleOutlined />
          {{
            t("datasetManagement.uploadTask.submittedAt", {
              time: formatTime(task.createdAt),
            })
          }}<template v-if="task.status === 'completed'">
            ·
            {{
              t("datasetManagement.uploadTask.completedAt", {
                time: formatTime(task.updatedAt),
              })
            }}</template
          >
        </div>
      </div>
    </div>
  </a-drawer>
</template>

<style scoped lang="less">
.utd-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.utd-item {
  padding: 12px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}

.utd-item-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.utd-item-icon {
  display: grid;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  place-items: center;
  border-radius: 8px;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}

.utd-item-title {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
}

.utd-item-name {
  color: var(--dm-text);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.utd-item-file {
  color: var(--dm-text-3);
  font-size: 0.12rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.utd-item-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 4px;
}

.utd-item-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
  color: var(--dm-text-2);
  font-size: 0.12rem;
}

.utd-item-progress {
  margin-top: 4px;
  margin-bottom: 0;
}

.utd-item-error {
  margin: 6px 0 0;
  color: var(--dm-error, #d4380d);
  font-size: 0.12rem;
}

.utd-item-controls {
  margin-top: 6px;
  text-align: right;
}

.utd-item-time {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 8px;
  color: var(--dm-text-3);
  font-size: 0.12rem;
}
</style>
