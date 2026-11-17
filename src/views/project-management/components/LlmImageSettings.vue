<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { ApartmentOutlined } from "@ant-design/icons-vue";
import PromptStructurePreview from "./PromptStructurePreview.vue";
import type { PromptStructurePreview as PromptPreviewResult } from "@/api/llm-image-project/prompt-preview";
import {
  getLlmImageSystemConfig,
  getLlmPromptStructurePreview,
} from "@/api/llm-image-project";
import type { LlmImageConfig } from "@/api/llm-image-project/types";
import llmImageForm from "@/locales/messages/llm-image-form";

const props = defineProps<{
  mode: "create" | "view";
  section: "prompt" | "trial" | "model";
  modelValue: LlmImageConfig;
}>();
const emit = defineEmits<{
  (event: "update:modelValue", value: LlmImageConfig): void;
}>();
const { t } = useI18n({
  useScope: "local",
  messages: { "zh-CN": { llmImageForm } },
});
// 三个分区共享父级快照，各自保留副本，不能直接修改父组件数据。
const form = reactive<LlmImageConfig>(
  JSON.parse(JSON.stringify(props.modelValue)),
);
const error = ref("");
const systemError = ref(false);
const systemReady = ref(props.mode === "view");
let systemRequest: Promise<void> | undefined;
const disabled = computed(() => props.mode === "view");
const rootClasses = computed(() => ({
  "llm-image-settings--prompt": props.section === "prompt",
}));
watch(
  () => props.modelValue,
  (value) => {
    // 忽略等值回填，避免不同分区相互触发更新循环。
    if (JSON.stringify(value) !== JSON.stringify(form))
      Object.assign(form, JSON.parse(JSON.stringify(value)));
  },
  { deep: true },
);
watch(form, () => emit("update:modelValue", JSON.parse(JSON.stringify(form))));

const previewResult = shallowRef<PromptPreviewResult>();
const previewBusy = ref(false);
const previewOpen = ref(false);
const previewFailed = ref(false);
const previewErrorMessage = ref("");
const generatedFrom = ref("");
let previewRequestId = 0;
// 预览绑定提示词和冻结的协议快照，不随用户编辑偷偷沿用上次结果。
const previewSignature = computed(() =>
  JSON.stringify([form.prompt, form.systemConfigVersion, form.mapping]),
);
const previewStale = computed(() =>
  Boolean(
    generatedFrom.value && generatedFrom.value !== previewSignature.value,
  ),
);
watch(previewSignature, () => {
  // 编辑期间可立即重新生成；上一请求的迟到响应由编号拦截。
  previewRequestId++;
  previewBusy.value = false;
});

/** 将用户提示词交给管理员配置的后端模型服务；结果仅作预览，不改正式协议。 */
async function handleGeneratePreview(): Promise<void> {
  if (!form.prompt.trim() || previewBusy.value || disabled.value) return;
  previewOpen.value = true;
  previewFailed.value = false;
  previewErrorMessage.value = "";
  previewResult.value = undefined;
  const requestId = ++previewRequestId;
  const signature = previewSignature.value;
  generatedFrom.value = signature;
  previewBusy.value = true;
  try {
    const result = await getLlmPromptStructurePreview(form.prompt);
    // 切换提示词、协议或发起新请求后，旧响应不得回填当前预览。
    if (requestId === previewRequestId && signature === previewSignature.value)
      previewResult.value = result;
  } catch (failure) {
    if (requestId === previewRequestId) {
      previewFailed.value = true;
      previewErrorMessage.value =
        failure instanceof Error
          ? failure.message
          : t("llmImageForm.previewFailed");
    }
  } finally {
    if (requestId === previewRequestId) previewBusy.value = false;
  }
}

/** 只在新建时读取管理员指定的服务和协议；旧项目始终保留其创建快照。 */
async function readSystemConfig(): Promise<void> {
  systemReady.value = false;
  systemError.value = false;
  try {
    const config = await getLlmImageSystemConfig();
    form.modelId = config.modelId;
    form.modelName = config.modelName;
    form.mapping = structuredClone(config.mapping);
    form.systemConfigVersion = config.version;
    systemReady.value = true;
    error.value = "";
  } catch {
    // 失败必须显式阻止创建，不能回退为候选列表第一项或旧项目的模型。
    systemError.value = true;
  }
}

/** 加载和重试使用同一请求，提交时等待它完成，防止读到半份配置。 */
function handleLoadSystemConfig(): void {
  systemRequest = readSystemConfig();
}

/** 系统配置可用后再校验用户输入；关闭试标不检查已隐藏的数量草稿。 */
async function validate(): Promise<void> {
  error.value = "";
  if (props.mode === "create" && props.section === "model") {
    await systemRequest;
    if (!systemReady.value || systemError.value) {
      error.value = t("llmImageForm.systemUnavailable");
      throw new Error(error.value);
    }
  }
  if (!form.prompt.trim()) error.value = t("llmImageForm.promptRequired");
  else if (
    form.trialEnabled &&
    (!Number.isSafeInteger(form.trialCount) || form.trialCount < 1)
  )
    error.value = t("llmImageForm.trialRequired");
  if (error.value) throw new Error(error.value);
}

/** 返回已冻结配置的独立副本；后续修改表单不能污染提交快照。 */
function getForm(): LlmImageConfig {
  return JSON.parse(JSON.stringify(form));
}

onMounted(() => {
  // 提示词和试标分区不重复获取配置；详情不读取当前系统版本。
  if (props.mode === "create" && props.section === "model")
    handleLoadSystemConfig();
});
defineExpose({ validate, getForm });
</script>

<template>
  <div class="llm-image-settings" :class="rootClasses">
    <div
      v-if="section === 'prompt'"
      class="lis-prompt-layout gap-16"
      :class="{ 'lis-prompt-layout--preview': previewOpen }"
    >
      <a-form-item class="lis-prompt" required>
        <template #label>
          <span class="flex items-center gap-8">
            {{ t("llmImageForm.prompt") }}
            <a-tooltip
              v-if="mode === 'create'"
              :title="t('llmImageForm.generatePreview')"
            >
              <a-button
                type="text"
                size="small"
                :aria-label="t('llmImageForm.generatePreview')"
                :loading="previewBusy"
                :disabled="!form.prompt.trim() || previewBusy"
                @click.prevent="handleGeneratePreview"
                ><ApartmentOutlined
              /></a-button>
            </a-tooltip>
          </span>
        </template>
        <a-textarea
          v-model:value="form.prompt"
          :disabled="disabled"
          :aria-label="t('llmImageForm.prompt')"
          :auto-size="{ minRows: 8, maxRows: 18 }"
        />
      </a-form-item>
      <PromptStructurePreview
        v-if="previewOpen"
        :result="previewResult"
        :stale="previewStale"
        :busy="previewBusy"
        :failed="previewFailed"
        :error-message="previewErrorMessage"
      />
    </div>
    <a-form-item v-else-if="section === 'trial'">
      <div class="lis-trial-row flex flex-wrap items-center gap-16">
        <a-checkbox v-model:checked="form.trialEnabled" :disabled="disabled">{{
          t("llmImageForm.trial")
        }}</a-checkbox>
        <template v-if="form.trialEnabled">
          <label
            for="llm-trial-count"
            class="lis-count-label flex items-center gap-4"
          >
            <span class="lis-required" aria-hidden="true">*</span
            >{{ t("llmImageForm.trialCount") }}
          </label>
          <a-input-number
            id="llm-trial-count"
            v-model:value="form.trialCount"
            :aria-label="t('llmImageForm.trialCount')"
            aria-required="true"
            :min="1"
            :precision="0"
            :disabled="disabled"
          />
        </template>
      </div>
    </a-form-item>
    <!-- 系统配置成功时不占页面空间；只有失败才显示可操作的业务反馈。 -->
    <div v-else-if="systemError" role="alert" class="lis-error">
      {{ t("llmImageForm.systemUnavailable") }}
      <a-button type="link" @click="handleLoadSystemConfig">{{
        t("llmImageForm.retry")
      }}</a-button>
    </div>
    <p v-if="error && !systemError" class="lis-error pmc-error" role="alert">
      {{ error }}
    </p>
  </div>
</template>

<style scoped>
.llm-image-settings {
  min-width: 0;
}
/* 提示词虽位于独立组件，仍与其后的日期保持普通字段的18px间距。 */
.llm-image-settings--prompt {
  margin-bottom: 18px;
  container: prompt-editor / inline-size;
}
/* 编辑区保持816px；可用宽度不足时右侧预览换到下一行。 */
.lis-prompt-layout {
  display: grid;
  grid-template-columns: minmax(0, 816px);
  align-items: stretch;
}
.lis-prompt-layout--preview {
  grid-template-columns: minmax(0, 816px) minmax(320px, 520px);
}
@container prompt-editor (width < 1152px) {
  .lis-prompt-layout--preview {
    grid-template-columns: minmax(0, 816px);
  }
}
.lis-prompt {
  flex: 0 1 816px;
  min-width: 0;
  max-width: 100%;
}
.lis-trial-row {
  width: 100%;
}
.lis-count-label {
  font-weight: 600;
}
.lis-required,
.lis-error {
  color: var(--dm-error);
}
</style>
