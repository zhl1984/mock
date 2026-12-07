<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import {
  CloseOutlined,
  CopyOutlined,
  PlayCircleOutlined,
  UploadOutlined,
} from "@ant-design/icons-vue";
import { formatDetectionOutput, parseTrialTargets } from "./trial-targets";
import PromptTrialTargets from "./PromptTrialTargets.vue";
import PromptStructurePreview from "@/views/project-management/components/PromptStructurePreview.vue";
import {
  getLlmPromptStructurePreview,
  type PromptStructurePreview as StructureResult,
} from "@/api/llm-image-project/prompt-preview";
import {
  preparePromptTrialSample,
  runPromptTemplateTrial,
  type PromptTemplateTrial,
} from "@/api/prompt-template-trial";
import { resolvePromptSystemVariables } from "./prompt-variables";

const props = withDefaults(
  defineProps<{
    prompt: string;
    disabled: boolean;
    detection: boolean;
    stacked?: boolean;
  }>(),
  { stacked: false },
);
const emit = defineEmits<{ "busy-change": [busy: boolean] }>();
const { t } = useI18n();
const sample = ref<
  Awaited<ReturnType<typeof preparePromptTrialSample>> & {
    name: string;
    previewUrl: string;
  }
>();
const preparing = ref(false);
const running = ref(false);
const result = ref<PromptTemplateTrial & { displayOutput: string }>();
const structure = ref<StructureResult>();
const structureBusy = ref(false);
const structureError = ref<string>();
const imageError = ref("");
const runError = ref("");
const previewStyle = computed(() => {
  const original = sample.value?.original;
  return original
    ? { "--ptp-image-ratio": original.width / original.height }
    : undefined;
});
// Always plot from model coordinates, independently of the displayed JSON.
const targets = computed(() =>
  sample.value && result.value
    ? parseTrialTargets(
        result.value.output,
        sample.value,
        result.value.detectionGrid,
      )
    : [],
);
const canRun = computed(
  () =>
    !props.disabled &&
    !preparing.value &&
    !running.value &&
    !structureBusy.value &&
    !!sample.value &&
    !!props.prompt.trim(),
);
let selection = 0;
let revision = 0;

/** Results belong to the selected image and the exact draft used for the call. */
function clearResult(): void {
  revision++;
  result.value = undefined;
  structure.value = undefined;
  structureBusy.value = false;
  structureError.value = undefined;
  runError.value = "";
}

watch([() => props.prompt, () => props.detection], clearResult, {
  flush: "sync",
});

/** Drop the local sample and ignore any unfinished image decoding. */
function removeSample(): void {
  selection++;
  if (sample.value) URL.revokeObjectURL(sample.value.previewUrl);
  sample.value = undefined;
  preparing.value = false;
  imageError.value = "";
  clearResult();
}

onBeforeUnmount(removeSample);

/** Ant Upload handles the picker and drop target; the sample stays in memory until testing. */
function handleSelect(file: File): false {
  // A locked preview must also ignore files delivered by an upload event.
  if (props.disabled) return false;
  removeSample();
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    imageError.value = t("promptTemplates.trial.invalidImage");
    return false;
  }
  const current = selection;
  preparing.value = true;
  void preparePromptTrialSample(file)
    .then((prepared) => {
      // Create the original-file URL only for the currently selected sample.
      if (current !== selection) return;
      sample.value = {
        ...prepared,
        name: file.name,
        previewUrl: URL.createObjectURL(file),
      };
    })
    .catch(() => {
      if (current === selection)
        imageError.value = t("promptTemplates.trial.invalidImage");
    })
    .finally(() => {
      if (current === selection) preparing.value = false;
    });
  return false;
}

/** Load the complete prompt structure independently of sample detections. */
async function loadStructure(prompt: string, current: number): Promise<void> {
  structureBusy.value = true;
  try {
    const response = await getLlmPromptStructurePreview(prompt);
    if (current !== revision) return;
    // Show the same field contract used by the detection result formatter.
    structure.value = props.detection
      ? {
          ...response,
          outputType: "array",
          sections: [
            {
              title: t("promptTemplates.trial.targetFields"),
              fields: [
                { name: "labelName", type: "string", required: true },
                {
                  name: "bbox",
                  type: "number[4]",
                  description: t("promptTemplates.trial.boxCoordinates"),
                  required: true,
                },
              ],
            },
          ],
        }
      : response;
  } catch (error) {
    if (current === revision) {
      structureError.value = error instanceof Error ? error.message : "";
    }
  } finally {
    // An older request cannot update a newer trial's loading state.
    if (current === revision) structureBusy.value = false;
  }
}

/** Discard a late response if the draft or sample changed during inference. */
async function handleRun(): Promise<void> {
  if (!canRun.value || !sample.value) return;
  clearResult();
  const current = revision;
  running.value = true;
  emit("busy-change", true);
  const prompt = resolvePromptSystemVariables(props.prompt, {
    imageName: sample.value.name,
    width: sample.value.width,
    height: sample.value.height,
  });
  const sampleInput = sample.value;
  const structureRequest = loadStructure(prompt, current);
  try {
    const response = await runPromptTemplateTrial(
      prompt,
      sampleInput.image,
      undefined,
      undefined,
      true,
    );
    if (current !== revision) return;
    // Only detection-only templates opt in to the two-field array contract.
    const displayOutput = props.detection
      ? formatDetectionOutput(
          response.output,
          response.detectionGrid
            ? { ...sampleInput, grid: response.detectionGrid }
            : undefined,
        )
      : response.output;
    if (displayOutput === undefined)
      throw new Error(t("promptTemplates.trial.invalidDetectionOutput"));
    result.value = { ...response, displayOutput };
  } catch (error) {
    if (current === revision)
      runError.value =
        error instanceof Error
          ? error.message
          : t("promptTemplates.trial.failed");
  } finally {
    // Keep the submitted prompt read-only until both requests have settled.
    await structureRequest;
    running.value = false;
    emit("busy-change", false);
  }
}

/** Copy exactly the text displayed in the output field. */
async function handleCopyOutput(): Promise<void> {
  if (!result.value) return;
  try {
    await navigator.clipboard.writeText(result.value.displayOutput);
    message.success(t("promptTemplates.trial.copied"));
  } catch {
    message.error(t("promptTemplates.trial.copyFailed"));
  }
}
</script>

<template>
  <section
    class="prompt-trial-panel"
    :class="{ 'prompt-trial-panel--stacked': stacked }"
    :aria-label="t('promptTemplates.trial.sample')"
  >
    <div class="ptp-toolbar items-center gap-8 m-b-8">
      <h2 class="ptp-title font-lg font-bold m-0">
        {{ t("promptTemplates.trial.sample") }}
      </h2>
      <span class="font-sm ptp-filename" :title="sample?.name">{{
        sample?.name
      }}</span>
      <a-button
        type="text"
        size="small"
        :title="t('promptTemplates.trial.run')"
        :aria-label="t('promptTemplates.trial.run')"
        :loading="running"
        :disabled="!canRun"
        @click="handleRun"
      >
        <template #icon><PlayCircleOutlined /></template>
      </a-button>
    </div>
    <div class="ptp-sample-area">
      <div v-if="sample" class="ptp-preview">
        <div class="ptp-image" :style="previewStyle">
          <img :src="sample.previewUrl" :alt="sample.name" />
          <PromptTrialTargets :targets="targets" />
        </div>
        <a-button
          class="ptp-close"
          size="small"
          :title="t('promptTemplates.trial.remove')"
          :aria-label="t('promptTemplates.trial.remove')"
          :disabled="disabled"
          @click="removeSample"
        >
          <template #icon><CloseOutlined /></template>
        </a-button>
      </div>
      <a-spin v-else :spinning="preparing">
        <a-upload-dragger
          class="ptp-upload"
          :aria-disabled="disabled"
          height="100%"
          accept="image/jpeg,image/png,image/webp"
          :before-upload="handleSelect"
          :show-upload-list="false"
          :disabled="disabled"
        >
          <div class="ptp-upload-content">
            <UploadOutlined />
            <div class="font-base m-t-8">
              {{ t("promptTemplates.trial.select") }}
            </div>
            <div class="font-sm ptp-secondary">
              {{ t("promptTemplates.trial.formats") }}
            </div>
          </div>
        </a-upload-dragger>
      </a-spin>
    </div>
    <a-alert
      v-if="imageError"
      class="m-t-8"
      type="error"
      show-icon
      :message="imageError"
    />
    <a-alert
      v-if="runError"
      class="m-t-12"
      type="error"
      show-icon
      :message="runError"
    />
    <div class="ptp-results gap-12 m-t-16">
      <div class="ptp-output-column">
        <div class="ptp-label flex-between items-center font-base font-bold">
          <span>{{ t("promptTemplates.trial.output") }}</span>
          <a-button
            v-if="result"
            type="text"
            size="small"
            :title="t('promptTemplates.trial.copyOutput')"
            :aria-label="t('promptTemplates.trial.copyOutput')"
            @click="handleCopyOutput"
          >
            <template #icon><CopyOutlined /></template>
          </a-button>
        </div>
        <div class="ptp-output-area" aria-live="polite">
          <a-textarea
            class="ptp-output-value"
            :value="result?.displayOutput ?? ''"
            :disabled="!result"
            readonly
            :aria-label="t('promptTemplates.trial.output')"
          />
        </div>
      </div>
      <PromptStructurePreview
        :result="structure"
        :busy="structureBusy"
        :failed="structureError !== undefined"
        :error-message="structureError"
        :stale="false"
      />
    </div>
  </section>
</template>

<style scoped>
.prompt-trial-panel {
  display: flex;
  flex-direction: column;
}
/* 保留样本区原本的 240px，剩余高度由样本区和输出框均分。 */
.ptp-sample-area {
  position: relative;
  flex: 1 0 240px;
}
/* Keep long output and expanded fields within their own scrollable column. */
.ptp-results {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  flex: 1 0 0;
  min-height: 110px;
}
/* 仅垂直单卡预览布局使用固定高度，避免影响其他模板的左右分栏自适应高度。 */
.prompt-trial-panel--stacked .ptp-sample-area {
  flex: none;
  height: 260px;
}
.prompt-trial-panel--stacked .ptp-results {
  flex: none;
  min-height: 240px;
}
.ptp-output-column {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.ptp-output-area {
  position: relative;
  flex: 1 0 0;
  min-height: 60px;
}
.ptp-output-area .ptp-output-value {
  position: absolute;
  inset: 0;
  height: 100%;
  background: var(--dm-bg-container);
  color: var(--dm-text);
  resize: none;
}
.ptp-title {
  line-height: 24px;
}
.ptp-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr);
  min-height: 24px;
}
.ptp-toolbar > :last-child {
  justify-self: end;
}
.ptp-label {
  min-height: 30px;
  line-height: 22px;
  padding-bottom: 5px;
}
.ptp-secondary {
  color: var(--dm-text-3);
}
/* 让上传点击区撑满虚线框，整组图标和文字一起居中。 */
.ptp-sample-area > :deep(.ant-spin-nested-loading),
.ptp-preview {
  position: absolute;
  inset: 0;
}
.ptp-sample-area :deep(.ant-spin-container),
.ptp-sample-area :deep(.ant-upload-wrapper) {
  height: 100%;
}
.ptp-sample-area :deep(.ant-upload-wrapper) {
  display: block;
}
.ptp-upload :deep(.ant-upload-drag .ant-upload-btn) {
  display: grid;
  place-items: center;
}
.ptp-upload-content {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.ptp-preview {
  container-type: size;
  display: grid;
  place-items: center;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
}
.ptp-image {
  position: relative;
  width: min(100cqw, calc(100cqh * var(--ptp-image-ratio)));
}
.ptp-image img {
  display: block;
  width: 100%;
  height: auto;
}
.ptp-close {
  position: absolute;
  top: 8px;
  right: 8px;
}
.ptp-filename {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: center;
}
</style>
