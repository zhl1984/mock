<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  ApiOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  DeleteOutlined,
  InboxOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons-vue";
import type {
  ModelApiConnectionResult,
  TestableModelOption,
} from "@/api/model-test";
import type { VisionModelKind } from "@/api/vision-models";
import type { LocalUploadImageItem } from "../types";

const props = defineProps<{
  modelOptions: TestableModelOption[];
  modelsLoading: boolean;
  selectedModelKey: string | undefined;
  apiEndpoint: string;
  prompt: string;
  files: LocalUploadImageItem[];
  testingConnection: boolean;
  connectionResult: ModelApiConnectionResult | null;
  connectionError: string;
  running: boolean;
  isLiveMode: boolean;
  promptOptional: boolean;
  visionKind: VisionModelKind | null;
  progress: { current: number; total: number };
}>();

const emit = defineEmits<{
  "select-model": [key: string | undefined];
  "update:apiEndpoint": [value: string];
  "update:prompt": [value: string];
  "test-connection": [];
  "add-file": [file: File];
  "remove-file": [uid: string];
  "clear-files": [];
  "start-test": [];
  reset: [];
}>();

const { t } = useI18n();

const selectOptions = computed(() =>
  props.modelOptions.map((item) => ({
    value: item.key,
    label: item.modelName,
    sourceLabel:
      item.source === "search"
        ? t("modelTest.form.sourceSearch")
        : t("modelTest.form.sourceNormal"),
    apiEndpoint: item.apiEndpoint,
  })),
);

const canStartTest = computed(
  () =>
    !props.running &&
    props.files.length > 0 &&
    props.apiEndpoint.trim().length > 0 &&
    (props.promptOptional || props.prompt.trim().length > 0),
);

const promptPlaceholder = computed(() => {
  if (props.visionKind === "yolov10") {
    return t("modelTest.form.promptPlaceholderYolo");
  }
  if (props.visionKind === "sam3") {
    return t("modelTest.form.promptPlaceholderSam3");
  }
  return t("modelTest.form.promptPlaceholder");
});

const startButtonText = computed(() =>
  props.running
    ? t("modelTest.form.runningTest", {
        current: props.progress.current,
        total: props.progress.total,
      })
    : t("modelTest.form.startTest"),
);

const selectedFilesSummary = computed(() =>
  t("modelTest.form.selectedCount", { count: props.files.length }),
);

const modeTagLabel = computed(() =>
  props.isLiveMode
    ? t("modelTest.form.sourceLiveTag")
    : t("modelTest.form.sourceMockTag"),
);

const modeTagColor = computed(() => (props.isLiveMode ? "blue" : "default"));

const connectionStatusClass = computed(() =>
  props.connectionError
    ? "mtf-conn-status--err"
    : props.connectionResult
      ? "mtf-conn-status--ok"
      : "",
);

/** 下拉搜索按模型名称与接口地址模糊匹配。 */
function filterModelOption(
  input: string,
  option?: { label?: string; apiEndpoint?: string },
): boolean {
  const keyword = input.trim().toLowerCase();
  if (!keyword) return true;
  const label = (option?.label ?? "").toLowerCase();
  const endpoint = (option?.apiEndpoint ?? "").toLowerCase();
  return label.includes(keyword) || endpoint.includes(keyword);
}

/** 选中模型变更后同步通知父组件更新 API 地址。 */
function handleModelChange(value: unknown): void {
  emit("select-model", typeof value === "string" ? value : undefined);
}

/** 同步模型 API 输入框内容。 */
function handleEndpointInput(value: string): void {
  emit("update:apiEndpoint", value);
}

/** 同步提示词多行文本框内容。 */
function handlePromptInput(value: string): void {
  emit("update:prompt", value);
}

/** 一键填入示例提示词，降低首次测试输入成本。 */
function handleFillSamplePrompt(): void {
  emit("update:prompt", t("modelTest.form.samplePrompt"));
}

/** 拦截 Ant Upload 默认上传行为，交由页面内存解析预览并测试。 */
function handleBeforeUpload(file: File): false {
  emit("add-file", file);
  return false;
}

/** 触发模型 API 连通性探测。 */
function handleTestConnection(): void {
  emit("test-connection");
}

/** 移除单个已选本地文件。 */
function handleRemoveFile(uid: string): void {
  emit("remove-file", uid);
}

/** 清空全部已选本地文件。 */
function handleClearFiles(): void {
  emit("clear-files");
}

/** 发起模型图片测试。 */
function handleStartTest(): void {
  emit("start-test");
}

/** 重置表单与临时文件。 */
function handleReset(): void {
  emit("reset");
}
</script>

<template>
  <a-card class="model-test-form-card" :bordered="false">
    <div class="mtf-header flex-between gap-12 m-b-16">
      <div>
        <div class="mtf-title font-md font-bold">
          {{ t("modelTest.title") }}
        </div>
        <div class="mtf-subtitle font-xs m-t-4">
          {{ t("modelTest.subtitle") }}
        </div>
      </div>
      <a-tag :color="modeTagColor">{{ modeTagLabel }}</a-tag>
    </div>

    <a-form layout="vertical" class="mtf-form">
      <a-row :gutter="16">
        <a-col :xs="24" :md="10" :lg="8">
          <a-form-item :label="t('modelTest.form.modelName')">
            <a-select
              :value="selectedModelKey"
              :options="selectOptions"
              :loading="modelsLoading"
              :disabled="running"
              :placeholder="t('modelTest.form.modelNamePlaceholder')"
              :filter-option="filterModelOption"
              show-search
              allow-clear
              @change="handleModelChange"
            >
              <template #option="{ label, sourceLabel }">
                <div class="flex-between gap-8">
                  <span class="mtf-option-name">{{ label }}</span>
                  <a-tag class="mtf-option-tag">{{ sourceLabel }}</a-tag>
                </div>
              </template>
            </a-select>
          </a-form-item>
        </a-col>

        <a-col :xs="24" :md="14" :lg="16">
          <a-form-item :label="t('modelTest.form.modelApi')" required>
            <div class="flex gap-8 items-center">
              <a-input
                :value="apiEndpoint"
                :disabled="running"
                :placeholder="t('modelTest.form.modelApiPlaceholder')"
                allow-clear
                @update:value="handleEndpointInput"
              />
              <a-button
                :loading="testingConnection"
                :disabled="running || !apiEndpoint.trim()"
                @click="handleTestConnection"
              >
                <template #icon><ApiOutlined /></template>
                {{
                  testingConnection
                    ? t("modelTest.form.testingApi")
                    : t("modelTest.form.testApi")
                }}
              </a-button>
            </div>
            <div
              v-if="connectionResult || connectionError"
              class="mtf-conn-status font-xs m-t-6 flex items-center gap-6"
              :class="connectionStatusClass"
            >
              <CloseCircleFilled v-if="connectionError" />
              <CheckCircleFilled v-else />
              <span>{{ connectionError || connectionResult?.message }}</span>
            </div>
          </a-form-item>
        </a-col>
      </a-row>

      <a-row :gutter="16">
        <a-col :xs="24" :lg="12">
          <a-form-item :label="t('modelTest.form.localFiles')" required>
            <a-upload-dragger
              class="mtf-dragger"
              accept="image/jpeg,image/png,image/webp,image/bmp"
              multiple
              :disabled="running"
              :show-upload-list="false"
              :before-upload="handleBeforeUpload"
            >
              <div class="mtf-upload-inner">
                <InboxOutlined class="mtf-upload-icon" />
                <div class="font-base">
                  {{ t("modelTest.form.uploadTitle") }}
                </div>
                <div class="mtf-upload-hint font-xs m-t-4">
                  {{ t("modelTest.form.uploadHint") }}
                </div>
              </div>
            </a-upload-dragger>

            <div v-if="files.length" class="mtf-file-section m-t-10">
              <div class="flex-between m-b-8">
                <span class="font-xs mtf-file-count">{{
                  selectedFilesSummary
                }}</span>
                <a-button
                  type="link"
                  size="small"
                  danger
                  :disabled="running"
                  @click="handleClearFiles"
                >
                  {{ t("modelTest.form.clearFiles") }}
                </a-button>
              </div>
              <div class="mtf-file-list">
                <div
                  v-for="item in files"
                  :key="item.uid"
                  class="mtf-file-item flex items-center gap-8"
                >
                  <img
                    :src="item.previewUrl"
                    :alt="item.filePath"
                    class="mtf-file-thumb"
                  />
                  <div class="flex-1 mtf-file-meta">
                    <div class="mtf-file-path font-xs" :title="item.filePath">
                      {{ item.filePath }}
                    </div>
                    <div class="mtf-file-sub font-xs">
                      <span>{{ item.sizeText }}</span>
                      <span v-if="item.dimensionsText">
                        · {{ item.dimensionsText }}</span
                      >
                    </div>
                  </div>
                  <a-button
                    type="text"
                    size="small"
                    danger
                    :disabled="running"
                    :aria-label="t('modelTest.form.removeFile')"
                    @click="handleRemoveFile(item.uid)"
                  >
                    <template #icon><DeleteOutlined /></template>
                  </a-button>
                </div>
              </div>
            </div>
          </a-form-item>
        </a-col>

        <a-col :xs="24" :lg="12" class="flex-column justify-between">
          <a-form-item :required="!promptOptional" class="mtf-prompt-item">
            <template #label>
              <div class="flex-between w-full gap-8">
                <span>{{ t("modelTest.form.prompt") }}</span>
                <a-button
                  v-if="!promptOptional"
                  type="link"
                  size="small"
                  :disabled="running"
                  @click="handleFillSamplePrompt"
                >
                  {{ t("modelTest.form.fillSamplePrompt") }}
                </a-button>
              </div>
            </template>
            <a-textarea
              :value="prompt"
              :rows="5"
              :disabled="running"
              :placeholder="promptPlaceholder"
              @update:value="handlePromptInput"
            />
          </a-form-item>

          <div class="mtf-actions flex justify-end gap-12">
            <a-button :disabled="running" @click="handleReset">
              <template #icon><ReloadOutlined /></template>
              {{ t("modelTest.form.reset") }}
            </a-button>
            <a-button
              type="primary"
              :loading="running"
              :disabled="!canStartTest"
              @click="handleStartTest"
            >
              <template #icon><PlayCircleOutlined /></template>
              {{ startButtonText }}
            </a-button>
          </div>
        </a-col>
      </a-row>
    </a-form>
  </a-card>
</template>

<style scoped>
.model-test-form-card {
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.mtf-title {
  color: var(--dm-text);
  line-height: 24px;
}

.mtf-subtitle {
  color: var(--dm-text-3);
}

.mtf-option-name {
  overflow: hidden;
  text-overflow: ellipsis;
}

.mtf-option-tag {
  margin-inline-end: 0;
}

.mtf-conn-status--ok {
  color: var(--ant-color-success, #52c41a);
}

.mtf-conn-status--err {
  color: var(--ant-color-error, #ff4d4f);
}

.mtf-upload-inner {
  padding: 6px 12px;
}

.mtf-upload-icon {
  font-size: 26px;
  color: var(--ant-color-primary, #1677ff);
  margin-bottom: 6px;
}

.mtf-upload-hint {
  color: var(--dm-text-3);
}

.mtf-file-count {
  color: var(--dm-text-2);
}

.mtf-file-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 8px;
  max-height: 152px;
  overflow-y: auto;
}

.mtf-file-item {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--dm-border-2);
  background: var(--dm-fill-4);
}

.mtf-file-thumb {
  width: 38px;
  height: 38px;
  border-radius: 4px;
  object-fit: cover;
  flex-shrink: 0;
}

.mtf-file-meta {
  min-width: 0;
}

.mtf-file-path {
  color: var(--dm-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mtf-file-sub {
  color: var(--dm-text-3);
}

.mtf-prompt-item {
  margin-bottom: 12px;
}

.mtf-prompt-item :deep(.ant-form-item-label > label) {
  width: 100%;
}

.mtf-actions {
  padding-top: 4px;
}
</style>
