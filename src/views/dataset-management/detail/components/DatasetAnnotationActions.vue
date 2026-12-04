<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { message } from "ant-design-vue";
import {
  CaretRightOutlined,
  ReloadOutlined,
  SettingOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import FormShell from "@/components/Form/FormShell.vue";
import {
  getDatasetPromptSettings,
  getDatasetAnnotationProgress,
  getDatasetAnnotationRun,
  listDatasetPromptTemplates,
  saveDatasetPromptSettings,
  submitDatasetAnnotation,
  type DatasetAnnotationRun,
} from "@/api/prompt-templates";

const props = defineProps<{
  datasetId: number;
  total: number;
  frameDemo?: boolean;
}>();
const { t } = useI18n();
const open = ref(false);
const loading = ref(false);
const settingsLoadFailed = ref(false);
const saving = ref(false);
const starting = ref(false);
const liveCompleted = ref<number>();
const restoring = ref(true);
const options = shallowRef<{ value: string; label: string }[]>([]);
const templatesEmpty = computed(
  () =>
    !loading.value && !settingsLoadFailed.value && options.value.length === 0,
);
const templateId = ref<string>();
const savedTemplateId = ref<string>();
const error = ref("");
const run = shallowRef<DatasetAnnotationRun>();
const now = ref(Date.now());
const progress = computed(() =>
  liveCompleted.value !== undefined
    ? {
        completed: liveCompleted.value,
        total: props.total,
        status: "running" as const,
      }
    : run.value && getDatasetAnnotationProgress(run.value, now.value),
);
const canRetry = computed(
  () =>
    progress.value?.status === "failed" &&
    progress.value.total === props.total &&
    run.value?.templateId === savedTemplateId.value,
);
const hasDifferentTemplate = computed(
  () =>
    !!savedTemplateId.value && savedTemplateId.value !== run.value?.templateId,
);
const startDisabled = computed(
  () =>
    restoring.value ||
    saving.value ||
    starting.value ||
    props.total <= 0 ||
    progress.value?.status === "running" ||
    (progress.value?.status === "completed" &&
      progress.value.total === props.total &&
      !hasDifferentTemplate.value),
);
const startLabel = computed(() =>
  t(
    canRetry.value
      ? "datasetImport.annotationRetry"
      : "datasetImport.annotationStart",
  ),
);
const statusColors = {
  running: "processing",
  failed: "error",
  completed: "success",
} as const;
let timer: ReturnType<typeof setInterval> | undefined;

/** 已有任务按提交时间恢复；轮询仅在模拟任务运行时刷新计数。 */
function showRun(value: DatasetAnnotationRun | undefined): void {
  run.value = value;
  now.value = Date.now();
  clearInterval(timer);
  if (progress.value?.status === "running")
    timer = setInterval(() => {
      now.value = Date.now();
      if (progress.value?.status !== "running") clearInterval(timer);
    }, 150);
}

/** 恢复上次任务和已保存模板，让刷新后的按钮状态与保存后保持一致。 */
async function restoreRun(): Promise<void> {
  try {
    const [previous, settings] = await Promise.all([
      getDatasetAnnotationRun(props.datasetId),
      getDatasetPromptSettings(props.datasetId),
    ]);
    if (!disposed) {
      showRun(previous);
      savedTemplateId.value = settings.templateId;
    }
  } catch {
    if (!disposed) message.error(t("datasetImport.annotationRunLoadFailed"));
  } finally {
    if (!disposed) restoring.value = false;
  }
}

let disposed = false;
onMounted(restoreRun);
onBeforeUnmount(() => {
  disposed = true;
  clearInterval(timer);
});

/** 每次打开使用已确认的配置，避免取消的草稿被下一次编辑沿用。 */
async function handleSettings(): Promise<void> {
  if (loading.value || saving.value) return;
  open.value = true;
  loading.value = true;
  settingsLoadFailed.value = false;
  error.value = "";
  options.value = [];
  templateId.value = undefined;
  try {
    const [settings, templates] = await Promise.all([
      getDatasetPromptSettings(props.datasetId),
      listDatasetPromptTemplates(),
    ]);
    templateId.value = settings.templateId;
    options.value = templates.map(({ id, name }) => ({
      value: id,
      label: name,
    }));
    error.value = "";
  } catch {
    settingsLoadFailed.value = true;
    error.value = t("datasetImport.annotationSettingsLoadFailed");
  } finally {
    loading.value = false;
  }
}

/** 关闭弹窗时不保存；写入期间等待结果。 */
function handleClose(): void {
  if (!saving.value) open.value = false;
}

/** 确认仅保存绑定，用户可清空选择解除引用。 */
async function handleConfirm(): Promise<void> {
  if (!open.value || loading.value || saving.value || settingsLoadFailed.value)
    return;
  saving.value = true;
  error.value = "";
  try {
    await saveDatasetPromptSettings(props.datasetId, {
      enabled: Boolean(templateId.value),
      templateId: templateId.value,
    });
    savedTemplateId.value = templateId.value;
    open.value = false;
  } catch (cause) {
    error.value =
      cause instanceof Error
        ? cause.message
        : t("datasetImport.annotationSettingsSaveFailed");
  } finally {
    saving.value = false;
  }
}

/** 提交时由 API 读取已保存的模板，未确认的选择不参与任务。 */
async function handleStart(): Promise<void> {
  if (startDisabled.value) return;
  starting.value = true;
  try {
    const nextRun = await submitDatasetAnnotation(
      props.datasetId,
      props.total,
      (completed) => {
        if (!disposed) liveCompleted.value = completed;
      },
    );
    if (!disposed) {
      showRun(nextRun);
      if (nextRun.error) message.error(nextRun.error);
    }
  } catch (cause) {
    message.error(
      cause instanceof Error
        ? cause.message
        : t("datasetImport.annotationStartFailed"),
    );
  } finally {
    liveCompleted.value = undefined;
    starting.value = false;
  }
}
</script>

<template>
  <div class="dataset-annotation-actions daa-row items-center gap-16">
    <span class="daa-label font-base">{{
      t("datasetImport.multimodalAnnotation")
    }}</span>
    <div class="items-center gap-12">
      <a-tooltip :title="t('datasetImport.annotationSettings')">
        <a-button
          class="dd-vector-button flex-center"
          :aria-label="t('datasetImport.annotationSettings')"
          :disabled="restoring"
          @click="handleSettings"
        >
          <template #icon><SettingOutlined /></template>
        </a-button>
      </a-tooltip>
      <a-tooltip :title="startLabel">
        <a-button
          class="dd-vector-button flex-center"
          :aria-label="startLabel"
          :loading="starting"
          :disabled="startDisabled"
          @click="handleStart"
        >
          <template #icon
            ><ReloadOutlined v-if="canRetry" /><CaretRightOutlined v-else
          /></template>
        </a-button>
      </a-tooltip>
      <a-tooltip
        :title="
          frameDemo ? t('datasetImport.frameAnnotationCountTip') : undefined
        "
      >
        <span class="font-base shrink-0"
          >{{ progress?.completed ?? 0 }} / {{ progress?.total ?? total }}</span
        >
      </a-tooltip>
      <a-tag
        v-if="progress"
        class="daa-status"
        :color="statusColors[progress.status]"
        >{{ t(`datasetImport.annotationStatus.${progress.status}`) }}</a-tag
      >
    </div>
    <FormShell
      :open="open"
      :width="480"
      :mask-closable="!saving"
      @cancel="handleClose"
    >
      <template #title
        ><h3 class="font-lg font-bold m-0">
          {{ t("datasetImport.annotationSettings") }}
        </h3></template
      >
      <a-form layout="vertical">
        <a-form-item
          class="m-b-0"
          :label="t('promptTemplates.title')"
          :validate-status="error ? 'error' : undefined"
          :help="error || undefined"
          :extra="templatesEmpty ? t('promptTemplates.empty') : undefined"
        >
          <a-select
            v-model:value="templateId"
            :aria-label="t('promptTemplates.title')"
            :options="options"
            :placeholder="t('promptTemplates.selectRequired')"
            :loading="loading"
            :disabled="saving || loading || settingsLoadFailed"
            :not-found-content="t('promptTemplates.empty')"
            show-search
            option-filter-prop="label"
            allow-clear
          />
          <a-button
            v-if="settingsLoadFailed"
            type="link"
            @click="handleSettings"
            >{{ t("semanticSearch.retry") }}</a-button
          >
        </a-form-item>
      </a-form>
      <template #footer>
        <a-button :disabled="saving" @click="handleClose">{{
          t("common.cancel")
        }}</a-button>
        <a-button
          type="primary"
          :loading="saving"
          :disabled="loading || settingsLoadFailed"
          @click="handleConfirm"
          >{{ t("common.confirmAction") }}</a-button
        >
      </template>
    </FormShell>
  </div>
</template>

<style scoped>
.daa-row {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
}
.daa-label {
  color: var(--dm-text-3);
}
.daa-status {
  border-radius: 999px;
  margin: 0;
}
</style>
