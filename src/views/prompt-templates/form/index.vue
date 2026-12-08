<script setup lang="ts">
import { computed, inject, reactive, ref, watch } from "vue";
import { message, type FormInstance } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import PromptContentEditor from "./PromptContentEditor.vue";
import PromptTrialPanel, {
  type PromptTrialStructureState,
} from "./PromptTrialPanel.vue";
import PromptStructurePreview from "@/views/project-management/components/PromptStructurePreview.vue";
import {
  extractLocalPromptStructure,
  resolvePromptStructure,
} from "./trial-structure";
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
const trialStructure = ref<PromptTrialStructureState>({ busy: false });
const optimizing = ref(false);
const error = ref("");
const id = computed(() =>
  typeof route.params.id === "string" ? route.params.id : undefined,
);
const readonly = computed(() => route.name === "prompt-templates-detail");

let structureVersion = 0;
let applyingOptimizedPrompt = false;

// 人工修改正文时同步清空旧结构，避免保留过期标注信息。
watch(
  () => form.prompt,
  (nextPrompt, prevPrompt) => {
    // 回填一键优化结果时保留已提取的标注信息结构，避免被同步监听清空。
    if (nextPrompt !== prevPrompt && !applyingOptimizedPrompt) {
      structureVersion++;
      trialStructure.value = { busy: false };
    }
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
  structureVersion++;
  optimizing.value = false;
  const recordId = id.value;
  trialBusy.value = false;
  trialStructure.value = { busy: false };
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

/** 同步试跑面板解析出的标注信息结构，供提示词右侧面板实时展示。 */
function handleStructureChange(next: PromptTrialStructureState): void {
  structureVersion++;
  trialStructure.value = next;
}

/** 同步提取提示词的标注信息结构；无显式结构或类别时回退本地结构解析。 */
function extractStructure(prompt: string): { hasLocal: boolean } {
  const version = ++structureVersion;
  const currentLoad = loadVersion;
  const local = extractLocalPromptStructure(prompt);
  if (local) {
    trialStructure.value = { result: local, busy: false };
    return { hasLocal: true };
  }
  trialStructure.value = { busy: true };
  void resolvePromptStructure(prompt)
    .then((result) => {
      // 仅在版本未过期且仍在当前页面记录时回写异步解析结果。
      if (version === structureVersion && currentLoad === loadVersion) {
        trialStructure.value = { result, busy: false };
      }
    })
    .catch((cause) => {
      if (version === structureVersion && currentLoad === loadVersion) {
        trialStructure.value = {
          busy: false,
          error: cause instanceof Error ? cause.message : "",
        };
      }
    });
  return { hasLocal: false };
}

/** 优化当前正文，先同步提取用户输入结构，再回填结果并标记本次保存可用。 */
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
  // 点击一键优化时立即基于用户输入提取并展示标注信息结构。
  const { hasLocal } = extractStructure(candidate);
  optimizing.value = true;
  try {
    const result = await reviewPromptTemplate(candidate);
    // 路由或待审输入变化后，旧响应不能解锁当前表单。
    if (
      current !== loadVersion ||
      candidate !== form.prompt ||
      types.join(",") !== form.types.join(",")
    )
      return;
    applyingOptimizedPrompt = true;
    try {
      form.prompt = result;
    } finally {
      applyingOptimizedPrompt = false;
    }
    // 原输入未含显式结构或类别时，若优化结果输出了显式结构则同步升级展示。
    if (!hasLocal) {
      const compiledLocal = extractLocalPromptStructure(result);
      if (compiledLocal) {
        structureVersion++;
        trialStructure.value = { result: compiledLocal, busy: false };
      }
    }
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
    optimizing.value ||
    trialBusy.value ||
    error.value
  )
    return;
  saving.value = true;
  const current = loadVersion;
  try {
    await formRef.value.validate();
    if (current !== loadVersion || optimizing.value || trialBusy.value) return;
    await savePromptTemplate({ ...form, prompt: form.prompt }, id.value);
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
            <div class="ptf-prompt-split">
              <a-form-item
                class="ptf-standard-prompt-field ptf-standard-last-item"
                name="prompt"
              >
                <PromptContentEditor
                  v-model="form.prompt"
                  :disabled="trialBusy || saving || optimizing"
                  :optimizing="optimizing"
                  required
                />
              </a-form-item>
              <PromptStructurePreview
                class="ptf-structure-panel"
                :result="trialStructure.result"
                :busy="trialStructure.busy"
                :failed="trialStructure.error !== undefined"
                :error-message="trialStructure.error"
                :stale="false"
              />
            </div>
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
            @structure-change="handleStructureChange"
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
        :disabled="loading || !!error || optimizing || trialBusy"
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

.ptf-standard-page :deep(.ptf-standard-last-item.ant-form-item) {
  margin-bottom: 0;
}

.ptf-standard-page .ptf-prompt-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  align-items: stretch;
  width: 100%;
}

.ptf-standard-page :deep(.ptf-standard-prompt-field),
.ptf-standard-page :deep(.ptf-standard-prompt-field .ant-form-item-row),
.ptf-standard-page
  :deep(.ptf-standard-prompt-field .ant-form-item-control-input-content) {
  width: 100%;
  max-width: none;
  min-width: 0;
}

/* 四个面板统一采用 24px 标题行 + 8px 下间距 + 520px 主体高度，避免受表单底部间距或校验提示拉伸。 */
.ptf-standard-page .ptf-structure-panel :deep(.psp-frame) {
  position: static;
  height: auto;
}

.ptf-standard-page .ptf-structure-panel :deep(.psp-header) {
  height: 24px;
  min-height: 24px;
  padding-bottom: 0;
  margin-bottom: 8px;
}

/* 与提示词内容、测试样本、模型输出标题保持完全一致的字号、字重与行高。 */
.ptf-standard-page .ptf-structure-panel :deep(.psp-header h3) {
  font-size: 0.16rem;
  font-weight: 600;
  line-height: 24px;
  color: var(--dm-text);
}

.ptf-standard-page .ptf-structure-panel :deep(.psp-body) {
  flex: none;
  box-sizing: border-box;
  height: 520px;
}

/* 去除标注信息结构各分组顶部分割线，保持清爽的分组留白。 */
.ptf-standard-page .ptf-structure-panel :deep(.psp-section) {
  border-top: none;
}

.ptf-standard-page .ptf-structure-panel :deep(.psp-section:first-child) {
  margin-top: 0;
}

@media (max-width: 960px) {
  .ptf-standard-page .ptf-prompt-split {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
