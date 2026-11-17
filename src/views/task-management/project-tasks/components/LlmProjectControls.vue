<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import {
  getLlmProject,
  rerunLlmTrial,
  stopLlmPendingTasks,
  updateLlmProjectConfig,
  type LlmImageProject,
} from "@/api/llm-image-project";

const props = defineProps<{ projectCode: string; taskId: string }>();
const emit = defineEmits<{ changed: [] }>();
const { t } = useI18n();
const project = shallowRef<LlmImageProject | null>(null);
const busy = ref(false),
  open = ref(false),
  newVersion = ref(false),
  prompt = ref("");
const explanation = computed(() =>
  t(
    newVersion.value
      ? "llmImageProject.configChange"
      : "llmImageProject.retryHint",
  ),
);

/** 只控制原工具栏按钮是否显示，不增加提示卡片或改变原页面布局。 */
async function refresh(): Promise<void> {
  try {
    project.value = await getLlmProject(props.projectCode);
  } catch (error: unknown) {
    message.error(
      error instanceof Error ? error.message : t("common.mockLoadFailed"),
    );
  }
}
/** 操作等待保存完成，原列表随后刷新，失败时保留弹窗和草稿。 */
async function handleAction(
  action: () => Promise<LlmImageProject>,
): Promise<boolean> {
  if (busy.value) return false;
  busy.value = true;
  try {
    project.value = await action();
    emit("changed");
    return true;
  } catch (error: unknown) {
    message.error(
      error instanceof Error ? error.message : t("common.mockLoadFailed"),
    );
    return false;
  } finally {
    busy.value = false;
  }
}
/** 停止仅影响未启动调用；已完成、审核中和历史结果保持真实状态。 */
function handleStop(): void {
  void handleAction(() => stopLlmPendingTasks(props.projectCode));
}
/** 重跑设置收在原按钮弹窗，重试与新版本的业务影响明确区分。 */
function handleRerun(): void {
  prompt.value = project.value?.config.prompt ?? "";
  newVersion.value = false;
  open.value = true;
}
/** 同配置只重试未完成项；修改提示词则建立新版本并重新试标。 */
async function handleConfirm(): Promise<void> {
  if (!project.value) return;
  const config = { ...project.value.config, prompt: prompt.value };
  const saved = await handleAction(() =>
    newVersion.value
      ? updateLlmProjectConfig(props.projectCode, config)
      : rerunLlmTrial(props.projectCode, props.taskId),
  );
  if (saved) open.value = false;
}
watch(() => props.projectCode, refresh, { immediate: true });
</script>
<template>
  <template v-if="project">
    <a-button type="link" :loading="busy" @click="handleRerun">{{
      t("llmImageProject.rerun")
    }}</a-button>
    <a-button type="link" :disabled="busy" @click="handleStop">{{
      t("llmImageProject.stopShort")
    }}</a-button>
    <a-modal
      :open="open"
      centered
      :title="t('llmImageProject.rerun')"
      :confirm-loading="busy"
      @cancel="open = false"
      @ok="handleConfirm"
    >
      <a-form layout="vertical">
        <a-form-item
          ><a-checkbox v-model:checked="newVersion">{{
            t("llmImageProject.newVersion")
          }}</a-checkbox></a-form-item
        >
        <a-form-item
          v-if="newVersion"
          :label="t('llmImageProject.prompt')"
          required
        >
          <a-textarea v-model:value="prompt" :rows="10" />
        </a-form-item>
        <p>{{ explanation }}</p>
      </a-form>
    </a-modal>
  </template>
</template>
