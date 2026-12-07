<script setup lang="ts">
import { computed, inject, reactive, ref, watch } from "vue";
import { message, type FormInstance } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import PromptContentEditor from "./PromptContentEditor.vue";
import PromptTrialPanel from "./PromptTrialPanel.vue";
import { reviewPromptTemplate } from "@/api/prompt-template-review";
import {
  getPromptTemplate,
  promptTemplateTypes,
  savePromptTemplate,
  type PromptTemplateType,
} from "@/api/prompt-templates";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
const formRef = ref<FormInstance>();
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
const loading = ref(false);
const saving = ref(false);
const trialBusy = ref(false);
const optimizedPrompt = ref<string>();
const optimizing = ref(false);
const error = ref("");
const id = computed(() =>
  typeof route.params.id === "string" ? route.params.id : undefined,
);
const readonly = computed(() => route.name === "prompt-templates-detail");
const requiresOptimization = computed(
  () =>
    !readonly.value &&
    (!form.prompt.trim() || optimizedPrompt.value !== form.prompt),
);

// 每次编辑正文都使当前优化结果失效，包括改回此前的内容。
watch(
  [() => form.prompt, () => form.types.join(",")],
  () => {
    optimizedPrompt.value = undefined;
  },
  { flush: "sync" },
);
const shellClass = computed(() =>
  readonly.value ? "ptf-view-page" : "ptf-standard-page",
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
  optimizedPrompt.value = undefined;
  optimizing.value = false;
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

/** 优化当前正文，先回填结果，再标记本次保存可用。 */
async function handleOptimize(): Promise<void> {
  if (
    !form.prompt.trim() ||
    !form.types.length ||
    loading.value ||
    saving.value ||
    trialBusy.value ||
    optimizing.value
  )
    return;
  const current = loadVersion;
  const candidate = form.prompt;
  const types = [...form.types];
  optimizing.value = true;
  optimizedPrompt.value = undefined;
  try {
    const result = await reviewPromptTemplate(candidate);
    // 路由或待审输入变化后，旧响应不能解锁当前表单。
    if (
      current !== loadVersion ||
      candidate !== form.prompt ||
      types.join(",") !== form.types.join(",")
    )
      return;
    form.prompt = result;
    optimizedPrompt.value = result;
    message.success(t("promptTemplates.optimized"));
  } catch (cause) {
    if (current === loadVersion)
      message.error(
        cause instanceof Error
          ? cause.message
          : t("llmImageForm.previewFailed"),
      );
  } finally {
    if (current === loadVersion) optimizing.value = false;
  }
}

/** Validate before saving; storage errors leave the form available for correction. */
async function submit(): Promise<void> {
  if (
    !formRef.value ||
    readonly.value ||
    loading.value ||
    saving.value ||
    requiresOptimization.value ||
    error.value
  )
    return;
  saving.value = true;
  const current = loadVersion;
  try {
    await formRef.value.validate();
    const prompt = optimizedPrompt.value;
    if (
      current !== loadVersion ||
      requiresOptimization.value ||
      prompt === undefined
    )
      return;
    await savePromptTemplate({ ...form, prompt }, id.value);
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
      <div v-if="!readonly" class="ptf-standard-content">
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
                :disabled="optimizing"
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
                v-model="form.prompt"
                :disabled="trialBusy || saving || optimizing"
                required
              />
            </a-form-item>
            <a-button
              class="m-t-8"
              :loading="optimizing"
              :disabled="
                !form.prompt.trim() ||
                !form.types.length ||
                loading ||
                saving ||
                trialBusy
              "
              @click="handleOptimize"
            >
              {{ t("promptTemplates.optimize") }}
            </a-button>
          </section>
        </a-form>

        <section
          v-if="!loading"
          class="ptf-standard-section ptf-standard-section--last"
        >
          <PromptTrialPanel
            :key="route.fullPath"
            :prompt="form.prompt"
            :disabled="saving || optimizing"
            stacked
            @busy-change="trialBusy = $event"
          />
        </section>
      </div>

      <div v-else>
        <a-form
          ref="formRef"
          class="app-form-page-form ptf-form"
          layout="vertical"
          :model="form"
          disabled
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
            />
          </a-form-item>
          <a-form-item
            class="ptf-prompt-field"
            name="prompt"
            :label="t('promptTemplates.prompt')"
          >
            <a-textarea v-model:value="form.prompt" :rows="10" />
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
      </div>
    </a-spin>
    <template #actions>
      <a-button
        v-if="!readonly"
        type="primary"
        :disabled="loading || !!error || requiresOptimization"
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

.ptf-view-page :deep(.afp-body) {
  container-type: size;
  --ptf-first-row-height: 27px;
  --ptf-footer-gap: 24px;
  --ptf-card-padding: 20px;
}

.ptf-section-title {
  line-height: 24px;
}

.prompt-template-form-page :deep(.ptf-name-field .ant-form-item-label) {
  height: var(--ptf-first-row-height);
}

@container (min-width: 800px) {
  /* 查看页的表单位于公共卡片内，扣除卡片内边距后与编辑页可用高度一致。 */
  .ptf-view-page .ptf-form {
    min-height: calc(
      100cqh - var(--ptf-footer-gap) - 2 * var(--ptf-card-padding)
    );
  }
}

/* 查看页正文占用表单剩余高度。 */
.prompt-template-form-page .ptf-form {
  display: flex;
  flex-direction: column;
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

.ptf-standard-page :deep(.app-form-page-form.ptf-standard-form) {
  width: 100%;
}

.ptf-standard-content {
  display: flex;
  flex-direction: column;
}

.ptf-standard-section {
  margin-bottom: 24px;
}

.ptf-standard-section--last {
  margin-bottom: 0;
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
  max-width: 816px;
}
</style>
