<script setup lang="ts">
import { computed, inject, reactive, ref, watch } from "vue";
import { message, type FormInstance } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import PromptContentEditor from "./PromptContentEditor.vue";
import PromptVariableDefinitions from "./PromptVariableDefinitions.vue";
import PromptTrialPanel from "./PromptTrialPanel.vue";
import {
  getPromptTemplate,
  promptTemplateTypes,
  savePromptTemplate,
  type PromptTemplateType,
} from "@/api/prompt-templates";

/** 仅用于本次新 Mock 的 2D 标准提示词模板编辑页预览，不影响其他模板与新建页。 */
const STANDARD_MOCK_TEMPLATE_ID = "000012";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
const formRef = ref<FormInstance>();
const editorRef = ref<InstanceType<typeof PromptContentEditor>>();
const form = reactive({
  name: "",
  prompt: "",
  description: "",
  types: [] as PromptTemplateType[],
});
const typeOptions = computed(() =>
  promptTemplateTypes.map((value) => ({
    value,
    label: t(`promptTemplates.types.${value}`),
  })),
);
const detectionTrial = computed(
  () => form.types.length === 1 && form.types[0] === "objectDetection",
);
const loading = ref(false);
const saving = ref(false);
const trialBusy = ref(false);
const error = ref("");
const id = computed(() =>
  typeof route.params.id === "string" ? route.params.id : undefined,
);
const readonly = computed(() => route.name === "prompt-templates-detail");
// 仅在编辑指定 Mock 模板时切换新版单卡垂直布局，其余模板保持原有交互不变。
const isStandardMockEdit = computed(
  () =>
    route.name === "prompt-templates-edit" &&
    id.value === STANDARD_MOCK_TEMPLATE_ID,
);
const shellClass = computed(() =>
  readonly.value
    ? "ptf-view-page"
    : isStandardMockEdit.value
      ? "ptf-standard-page"
      : "ptf-editor-page",
);
const title = computed(() =>
  t(
    readonly.value
      ? "promptTemplates.viewTitle"
      : id.value
        ? "promptTemplates.editTitle"
        : "promptTemplates.create",
  ),
);
const rules = computed(() => ({
  name: [
    {
      required: true,
      whitespace: true,
      message: t("promptTemplates.requiredName"),
    },
  ],
  prompt: [
    {
      required: true,
      whitespace: true,
      message: t("promptTemplates.requiredPrompt"),
    },
  ],
  types: [
    {
      type: "array" as const,
      required: true,
      message: t("promptTemplates.requiredType"),
    },
  ],
}));
let loadVersion = 0;

/** Reset shared form state when navigating between modes or records. */
async function load(): Promise<void> {
  const version = ++loadVersion;
  const recordId = id.value;
  trialBusy.value = false;
  error.value = "";
  loading.value = Boolean(recordId);
  Object.assign(form, { name: "", prompt: "", description: "", types: [] });
  formRef.value?.clearValidate();
  if (!recordId) return;
  try {
    const item = await getPromptTemplate(recordId);
    if (version === loadVersion) {
      const { name, prompt, description, types } = item;
      Object.assign(form, {
        name,
        prompt,
        description,
        types: [...(types ?? [])],
      });
    }
  } catch (cause) {
    if (version === loadVersion)
      error.value =
        cause instanceof Error ? cause.message : t("common.mockLoadFailed");
  } finally {
    if (version === loadVersion) loading.value = false;
  }
}

/** Return to the library without retaining an unsaved draft. */
function back(): void {
  void router.push({ name: "prompt-templates" });
}

/** 从变量定义卡片向提示词正文光标位置快捷插入系统变量占位。 */
function handleInsertVariable(token: string): void {
  if (readonly.value || trialBusy.value) return;
  editorRef.value?.insertVariable(token);
}

/** Validate before saving; storage errors leave the form available for correction. */
async function submit(): Promise<void> {
  if (
    !formRef.value ||
    readonly.value ||
    loading.value ||
    saving.value ||
    error.value
  )
    return;
  saving.value = true;
  const current = loadVersion;
  try {
    await formRef.value.validate();
    if (current !== loadVersion) return;
    await savePromptTemplate({ ...form }, id.value);
    if (current === loadVersion) {
      message.success(t("promptTemplates.saved"));
      back();
    }
  } catch (cause) {
    // Ant Design displays its validation errors beside the relevant input.
    if (cause instanceof Error) message.error(cause.message);
  } finally {
    saving.value = false;
  }
}

watch(
  () => route.fullPath,
  (path) => {
    setBreadcrumb?.(() => [
      { path: "/prompt-templates", title: t("promptTemplates.title") },
      { path, title: title.value },
    ]);
    void load();
  },
  { immediate: true },
);
</script>

<template>
  <DmAppFormPageShell class="prompt-template-form-page" :class="shellClass">
    <a-alert v-if="error" type="error" show-icon :message="error">
      <template #action
        ><a-button @click="load">{{
          t("common.mockReload")
        }}</a-button></template
      >
    </a-alert>
    <a-spin v-else :spinning="loading">
      <div v-if="isStandardMockEdit" class="ptf-standard-content">
        <a-form
          ref="formRef"
          class="app-form-page-form ptf-standard-form"
          layout="vertical"
          :model="form"
          :rules="rules"
          autocomplete="off"
        >
          <section class="ptf-standard-section">
            <h2 class="ptf-standard-heading font-md m-t-0 m-b-16">
              {{ t("promptTemplates.basicInfo") }}
            </h2>
            <a-form-item name="name" :label="t('promptTemplates.name')">
              <a-input v-model:value="form.name" />
            </a-form-item>
            <a-form-item name="types" :label="t('promptTemplates.type')">
              <a-select
                v-model:value="form.types"
                mode="multiple"
                :options="typeOptions"
                :placeholder="t('promptTemplates.requiredType')"
              />
            </a-form-item>
            <a-form-item
              class="ptf-standard-last-item"
              name="description"
              :label="t('promptTemplates.description')"
            >
              <a-textarea
                v-model:value="form.description"
                class="app-description-textarea"
                :rows="2"
              />
            </a-form-item>
          </section>

          <section class="ptf-standard-section">
            <a-form-item
              class="ptf-standard-prompt-field ptf-standard-last-item"
              name="prompt"
            >
              <PromptContentEditor
                ref="editorRef"
                v-model="form.prompt"
                :disabled="trialBusy"
                required
              />
            </a-form-item>
          </section>
        </a-form>

        <section class="ptf-standard-section">
          <PromptVariableDefinitions
            :prompt="form.prompt"
            :readonly="trialBusy"
            @insert="handleInsertVariable"
          />
        </section>

        <section
          v-if="!loading"
          class="ptf-standard-section ptf-standard-section--last"
        >
          <PromptTrialPanel
            :key="route.fullPath"
            :prompt="form.prompt"
            :detection="detectionTrial"
            :disabled="saving"
            stacked
            @busy-change="trialBusy = $event"
          />
        </section>
      </div>

      <div v-else class="ptf-content gap-24">
        <a-form
          ref="formRef"
          class="app-form-page-form ptf-form"
          layout="vertical"
          :model="form"
          :disabled="readonly"
          :rules="readonly ? undefined : rules"
          autocomplete="off"
        >
          <h2 class="ptf-section-title font-lg font-bold m-t-0 m-b-16">
            {{ t("promptTemplates.basicInfo") }}
          </h2>
          <a-form-item
            class="ptf-name-field"
            name="name"
            :label="t('promptTemplates.name')"
          >
            <a-input v-model:value="form.name" />
          </a-form-item>
          <a-form-item name="types" :label="t('promptTemplates.type')">
            <a-select
              v-model:value="form.types"
              mode="multiple"
              :options="typeOptions"
              :placeholder="
                readonly ? undefined : t('promptTemplates.requiredType')
              "
            />
          </a-form-item>
          <a-form-item
            class="ptf-prompt-field"
            name="prompt"
            :label="t('promptTemplates.prompt')"
          >
            <a-textarea
              v-model:value="form.prompt"
              :disabled="readonly || trialBusy"
              :rows="10"
            />
          </a-form-item>
          <a-form-item
            class="ptf-description-field"
            name="description"
            :label="t('promptTemplates.description')"
          >
            <a-textarea
              v-model:value="form.description"
              class="app-description-textarea"
              :rows="3"
            />
          </a-form-item>
        </a-form>
        <PromptTrialPanel
          v-if="!readonly && !loading"
          :key="route.fullPath"
          :prompt="form.prompt"
          :detection="detectionTrial"
          :disabled="saving"
          class="ptf-trial"
          @busy-change="trialBusy = $event"
        />
      </div>
    </a-spin>
    <template #actions>
      <a-button
        v-if="!readonly"
        type="primary"
        :disabled="loading || !!error"
        :loading="saving"
        @click="submit"
        >{{ t("common.confirm") }}</a-button
      >
      <a-button :disabled="saving" @click="back">{{
        t("common.cancel")
      }}</a-button>
    </template>
  </DmAppFormPageShell>
</template>

<style scoped>
/* 查看页只加宽正文，名称和描述仍沿用公共表单宽度。 */
.ptf-view-page .ptf-form {
  width: min(816px, 100%);
}

.ptf-editor-page {
  /* 二级布局默认右侧留 20px，此页与其余三侧统一为 24px。 */
  margin-right: 4px;
  background: transparent;
}

.prompt-template-form-page :deep(.afp-body) {
  container-type: size;
  --ptf-first-row-height: 27px;
  --ptf-footer-gap: 24px;
  --ptf-card-padding: 20px;
}

.ptf-editor-page :deep(.afp-card) {
  background: transparent;
}

.ptf-editor-page :deep(.afp-card > .ant-card-body) {
  padding: 0 0 var(--ptf-footer-gap);
}

.ptf-editor-page :deep(.afp-actions) {
  border-radius: 8px;
}

.ptf-editor-page .ptf-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

.ptf-editor-page .ptf-form,
.ptf-editor-page .ptf-trial {
  min-width: 0;
  padding: var(--ptf-card-padding);
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.ptf-section-title {
  line-height: 24px;
}

/* 首个表单标签与右侧样本按钮行共用高度，输入框和预览框从同一水平线开始。 */
.prompt-template-form-page :deep(.ptf-name-field .ant-form-item-label) {
  height: var(--ptf-first-row-height);
}

/* 两列共用一条底边；窄屏上下排列，避免压缩样本区域。 */
@container (min-width: 800px) {
  .ptf-editor-page .ptf-content {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    min-height: calc(100cqh - var(--ptf-footer-gap));
  }

  /* 查看页的表单位于公共卡片内，扣除卡片内边距后与编辑页可用高度一致。 */
  .ptf-view-page .ptf-form {
    min-height: calc(
      100cqh - var(--ptf-footer-gap) - 2 * var(--ptf-card-padding)
    );
  }
}

/* 两种布局都让正文占用表单剩余高度。 */
.prompt-template-form-page .ptf-form {
  display: flex;
  flex-direction: column;
}

.ptf-editor-page .ptf-form {
  width: 100%;
}

.prompt-template-form-page :deep(.ptf-description-field.ant-form-item) {
  margin-bottom: 0;
}

.prompt-template-form-page :deep(.ptf-prompt-field),
.prompt-template-form-page :deep(.ptf-prompt-field .ant-form-item-row) {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.prompt-template-form-page
  :deep(.ptf-prompt-field .ant-form-item-control-input) {
  flex: 1;
  align-items: stretch;
}

.prompt-template-form-page
  :deep(.ptf-prompt-field .ant-form-item-control-input-content) {
  display: flex;
  width: 100%;
  max-width: none;
}

.ptf-editor-page :deep(.ptf-prompt-field textarea) {
  resize: vertical;
}

/* 以下样式仅作用于 000012 标准模板编辑预览页的单卡垂直布局。 */
.ptf-standard-page :deep(.app-form-page-form.ptf-standard-form) {
  width: 100%;
}

.ptf-standard-content {
  display: flex;
  flex-direction: column;
}

.ptf-standard-section {
  padding-bottom: 24px;
  margin-bottom: 24px;
  border-bottom: 1px solid var(--dm-border-2);
}

.ptf-standard-section--last {
  padding-bottom: 0;
  margin-bottom: 0;
  border-bottom: 0;
}

.ptf-standard-heading {
  line-height: 22px;
  font-weight: 600;
  color: var(--dm-text);
}

.ptf-standard-last-item.ant-form-item {
  margin-bottom: 0;
}

.ptf-standard-page
  :deep(.ptf-standard-prompt-field .ant-form-item-control-input-content) {
  width: 100%;
  max-width: none;
}
</style>
