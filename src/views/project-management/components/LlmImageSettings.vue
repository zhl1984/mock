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
import { getLlmImageSystemConfig } from "@/api/llm-image-project";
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

/** 提交当前所选模板的独立快照，供项目和任务持久化。 */
function getPromptSnapshot(): Pick<
  LlmImageConfig,
  "prompt" | "promptTemplate"
> {
  const template = selectedTemplate.value;
  if (!template) throw new Error(t("llmImageForm.promptTemplateRequired"));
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
    <div v-if="section === 'prompt'" class="lis-prompt-layout">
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
}
/* 保持与其他表单字段一致的最大宽度，窄屏随容器收缩。 */
.lis-prompt-layout {
  display: grid;
  grid-template-columns: minmax(0, 816px);
  align-items: stretch;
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
