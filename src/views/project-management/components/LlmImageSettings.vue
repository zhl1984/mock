<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { ApartmentOutlined } from "@ant-design/icons-vue";
import PromptStructurePreview from "./PromptStructurePreview.vue";
import type { PromptStructurePreview as PromptPreviewResult } from "@/api/llm-image-project/prompt-preview";
import {
  getLlmImageSystemConfig,
  getLlmPromptStructurePreview,
} from "@/api/llm-image-project";
import type { LlmImageConfig } from "@/api/llm-image-project/types";
import {
  listProjectPromptTemplates,
  type PromptTemplate,
} from "@/api/prompt-templates";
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

const templates = shallowRef<PromptTemplate[]>([]);
const templateId = ref<string>();
const templateOptions = computed(() =>
  templates.value.map(({ id, name }) => ({ value: id, label: name })),
);
const selectedTemplate = computed(() =>
  templates.value.find(({ id }) => id === templateId.value),
);
const promptText = computed(() =>
  disabled.value ? form.prompt : (selectedTemplate.value?.prompt ?? ""),
);
const templatesLoading = ref(false);
const templatesFailed = ref(false);
let templateRequest: Promise<void> | undefined;

/** 合并同时进行的读取，窗口恢复焦点后同步在其他标签页保存的正文。 */
function refreshTemplates(): Promise<void> {
  if (templateRequest) return templateRequest;
  templatesLoading.value = true;
  templateRequest = listProjectPromptTemplates()
    .then((items) => {
      templates.value = items;
      // 已删除的选项不能继续在选择框中以原始 ID 显示。
      if (templateId.value && !selectedTemplate.value)
        templateId.value = undefined;
      templatesFailed.value = false;
    })
    .catch(() => {
      templatesFailed.value = true;
    })
    .finally(() => {
      templatesLoading.value = false;
      templateRequest = undefined;
    });
  return templateRequest;
}

/** 打开候选列表时读取最新模板；关闭时无需读取。 */
function handleTemplateDropdown(open: boolean): void {
  if (open) void refreshTemplates();
}

const previewResult = shallowRef<PromptPreviewResult>();
const previewBusy = ref(false);
const previewOpen = ref(false);
const previewFailed = ref(false);
const previewErrorMessage = ref("");
const previewStale = ref(false);
let previewRequestId = 0;
// ID 参与签名，切换到正文相同的另一个模板也需要重新预览。
const previewSignature = computed(() =>
  JSON.stringify([
    templateId.value,
    promptText.value,
    form.systemConfigVersion,
    form.mapping,
  ]),
);
watch(previewSignature, () => {
  // 模板切回原值也不能恢复上次预览；迟到响应由编号拦截。
  previewRequestId++;
  previewBusy.value = false;
  previewFailed.value = false;
  previewStale.value = previewOpen.value;
  previewResult.value = undefined;
  error.value = "";
});
const canPreview = computed(
  () =>
    Boolean(promptText.value.trim()) &&
    !previewBusy.value &&
    !templatesLoading.value &&
    !templatesFailed.value,
);

/** 将当前模板原文交给真实模型，接受结果前再次核对模板及解析协议。 */
async function handleGeneratePreview(): Promise<void> {
  if (!canPreview.value || disabled.value) return;
  const id = templateId.value;
  await refreshTemplates();
  // 读取期间用户切换模板或模板已删除，需要明确为当前模板重新发起。
  if (id !== templateId.value || !canPreview.value) return;
  previewOpen.value = true;
  previewStale.value = false;
  previewFailed.value = false;
  previewErrorMessage.value = "";
  previewResult.value = undefined;
  const requestId = ++previewRequestId;
  const signature = previewSignature.value;
  previewBusy.value = true;
  error.value = "";
  try {
    const result = await getLlmPromptStructurePreview(promptText.value);
    if (requestId !== previewRequestId) return;
    await refreshTemplates();
    // 切换提示词、协议或发起新请求后，旧响应不得回填当前预览。
    if (requestId !== previewRequestId || signature !== previewSignature.value)
      return;
    if (templatesFailed.value)
      throw new Error(t("llmImageForm.promptTemplatesUnavailable"));
    if (result.systemConfigVersion !== form.systemConfigVersion)
      throw new Error(t("llmImageForm.previewConfigChanged"));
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
  if (disabled.value) return;
  if (props.section === "prompt") {
    await refreshTemplates();
    if (templatesFailed.value)
      error.value = t("llmImageForm.promptTemplatesUnavailable");
    else if (!selectedTemplate.value)
      error.value = t("llmImageForm.promptTemplateRequired");
    else if (!previewResult.value)
      error.value = t("llmImageForm.previewRequired");
  } else if (props.section === "model") {
    await systemRequest;
    if (!systemReady.value || systemError.value)
      error.value = t("llmImageForm.systemUnavailable");
    else if (
      form.trialEnabled &&
      (!Number.isSafeInteger(form.trialCount) || form.trialCount < 1)
    )
      error.value = t("llmImageForm.trialRequired");
  }
  if (error.value) throw new Error(error.value);
}

/** 提交一个与成功预览对应的独立快照，供项目和任务持久化。 */
function getPromptSnapshot(): Pick<
  LlmImageConfig,
  "prompt" | "promptTemplate"
> {
  const template = selectedTemplate.value;
  if (!template || !previewResult.value)
    throw new Error(t("llmImageForm.previewRequired"));
  const { id, name, prompt } = template;
  return { prompt, promptTemplate: { id, name } };
}

/** 返回已冻结配置的独立副本；后续修改表单不能污染提交快照。 */
function getForm(): LlmImageConfig {
  return JSON.parse(JSON.stringify(form));
}

onMounted(() => {
  // 提示词和试标分区不重复获取配置；详情不读取当前系统版本。
  if (props.mode === "create" && props.section === "model")
    handleLoadSystemConfig();
  if (props.mode === "create" && props.section === "prompt") {
    void refreshTemplates();
    window.addEventListener("focus", refreshTemplates);
  }
});
onBeforeUnmount(() => window.removeEventListener("focus", refreshTemplates));
defineExpose({ validate, getForm, getPromptSnapshot });
</script>

<template>
  <div class="llm-image-settings" :class="rootClasses">
    <div
      v-if="section === 'prompt'"
      class="lis-prompt-layout gap-16"
      :class="{ 'lis-prompt-layout--preview': previewOpen }"
    >
      <a-form-item class="lis-prompt" :required="!disabled">
        <template #label>
          <span class="flex items-center gap-8">
            {{
              t(
                disabled && !form.promptTemplate
                  ? "llmImageForm.prompt"
                  : "llmImageForm.promptTemplate",
              )
            }}
            <a-tooltip
              v-if="mode === 'create'"
              :title="t('llmImageForm.generatePreview')"
            >
              <a-button
                type="text"
                size="small"
                :aria-label="t('llmImageForm.generatePreview')"
                :loading="previewBusy"
                :disabled="!canPreview"
                @click.prevent="handleGeneratePreview"
                ><ApartmentOutlined
              /></a-button>
            </a-tooltip>
          </span>
        </template>
        <a-select
          v-if="!disabled"
          v-model:value="templateId"
          :options="templateOptions"
          :loading="templatesLoading"
          :placeholder="t('llmImageForm.promptTemplateRequired')"
          :aria-label="t('llmImageForm.promptTemplate')"
          allow-clear
          show-search
          option-filter-prop="label"
          @dropdown-visible-change="handleTemplateDropdown"
        />
        <a-input
          v-else-if="form.promptTemplate"
          :value="form.promptTemplate.name"
          readonly
        />
        <div v-if="templatesFailed" class="lis-error" role="alert">
          {{ t("llmImageForm.promptTemplatesUnavailable") }}
          <a-button type="link" @click="refreshTemplates">{{
            t("llmImageForm.retry")
          }}</a-button>
        </div>
        <a-textarea
          v-if="disabled || selectedTemplate"
          :class="{ 'mt-8': !disabled || form.promptTemplate }"
          :value="promptText"
          readonly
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
