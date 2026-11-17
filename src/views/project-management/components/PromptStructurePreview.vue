<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type {
  PromptStructurePreview,
  PromptPreviewField,
} from "@/api/llm-image-project/prompt-preview";
import PromptStructureField from "./PromptStructureField.vue";
import llmImageForm from "@/locales/messages/llm-image-form";

const props = defineProps<{
  result?: PromptStructurePreview;
  stale: boolean;
  busy: boolean;
  failed: boolean;
  errorMessage?: string;
}>();
const { t } = useI18n({
  useScope: "local",
  messages: { "zh-CN": { llmImageForm } },
});
const selectedKey = ref("");
// 模型给出的分区与字段原样显示，不再按道路范例或管理员标注映射猜分组。
const sections = computed(() =>
  (props.result?.sections ?? []).map((section, index) => ({
    ...section,
    key: String(index),
    fields: section.fields.map((field, fieldIndex) => ({
      field,
      key: `${index}-${fieldIndex}`,
    })),
  })),
);
const selectedField = computed(
  () =>
    sections.value
      .flatMap((section) => section.fields)
      .find((field) => field.key === selectedKey.value)?.field,
);
// 切换响应或提示词后不保留另一份结构中同位置字段的选中详情。
watch(
  () => [props.result, props.stale],
  () => {
    selectedKey.value = "";
  },
);

/** 属性胶囊仅切换临时详情，不能修改模型返回的枚举或正式项目配置。 */
function handleSelectField(key: string): void {
  selectedKey.value = selectedKey.value === key ? "" : key;
}

/** 字段提示来自模型说明，不翻译或重命名用户自定义字段。 */
function fieldTitle(field: PromptPreviewField): string {
  return [field.path, field.type, field.description]
    .filter(Boolean)
    .join(" · ");
}
</script>

<template>
  <aside
    class="prompt-structure-preview"
    :aria-label="t('llmImageForm.previewTitle')"
    :aria-busy="busy"
  >
    <div class="psp-frame">
      <header class="psp-header flex-between items-center gap-8">
        <h3 class="font-base font-bold m-0">
          {{ t("llmImageForm.previewTitle") }}
        </h3>
        <span
          v-if="result && !stale && !busy && !failed"
          class="font-xs psp-muted"
          >{{ t("llmImageForm.previewOutputType") }}:
          {{ result.outputType }}</span
        >
      </header>
      <div class="psp-body">
        <p v-if="busy" role="status">{{ t("llmImageForm.previewLoading") }}</p>
        <p v-else-if="failed" role="alert" class="psp-error">
          {{ errorMessage || t("llmImageForm.previewFailed") }}
        </p>
        <p v-else-if="stale" role="status" class="psp-warning">
          {{ t("llmImageForm.previewStale") }}
        </p>
        <template v-else-if="result">
          <ul v-if="result.issues.length" class="psp-issues">
            <li
              v-for="(issue, index) in result.issues"
              :key="index"
              :class="issue.severity === 'error' ? 'psp-error' : 'psp-warning'"
            >
              {{ issue.message
              }}<span v-if="issue.path">（{{ issue.path }}）</span>
            </li>
          </ul>
          <section
            v-for="section in sections"
            :key="section.key"
            class="psp-section"
          >
            <div class="psp-section-heading flex-between items-center gap-8">
              <h4 class="font-base font-bold m-0">{{ section.title }}</h4>
              <span v-if="section.path" class="psp-muted font-sm">{{
                section.path
              }}</span>
            </div>
            <p v-if="section.description" class="psp-description font-sm">
              {{ section.description }}
            </p>
            <div class="psp-tags">
              <button
                v-for="item in section.fields"
                :key="item.key"
                type="button"
                class="psp-tag font-sm"
                :aria-pressed="selectedKey === item.key"
                :title="fieldTitle(item.field)"
                @click="handleSelectField(item.key)"
              >
                {{ item.field.name }}
              </button>
            </div>
            <div
              v-if="selectedKey.startsWith(`${section.key}-`) && selectedField"
              data-field-detail
              class="psp-field-detail"
            >
              <PromptStructureField :field="selectedField" />
            </div>
          </section>
          <section v-if="result.rules.length" class="psp-section">
            <h4 class="font-base font-bold m-0">
              {{ t("llmImageForm.previewRules") }}
            </h4>
            <ul class="psp-rules">
              <li v-for="(rule, index) in result.rules" :key="index">
                {{ rule }}
              </li>
            </ul>
          </section>
        </template>
      </div>
    </div>
  </aside>
</template>

<style scoped>
/* 两侧共享左侧编辑框高度，分区数量及内容长度只影响预览内部滚动。 */
.prompt-structure-preview {
  position: relative;
  min-width: 0;
  color: var(--dm-text);
}
.psp-frame {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
}
.psp-header {
  box-sizing: border-box;
  height: 30px;
  min-height: 30px;
  padding-bottom: 6px;
}
.psp-body {
  flex: 1;
  min-height: 0;
  padding: 0 12px 12px;
  overflow: auto;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
@container prompt-editor (width < 1152px) {
  .psp-frame {
    position: static;
    height: 420px;
  }
}
.psp-muted {
  color: var(--dm-text-3);
  overflow-wrap: anywhere;
}
.psp-section {
  padding-top: 12px;
  margin-top: 12px;
  border-top: 1px solid var(--dm-border);
}
.psp-section-heading {
  margin-bottom: 12px;
}
.psp-description {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.8;
}
.psp-tags {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.psp-tag {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 2px 8px;
  border: 1px solid var(--dm-border);
  border-radius: 16px;
  background: var(--dm-bg-container);
  color: var(--dm-text);
  text-align: center;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.psp-tag[aria-pressed="true"] {
  border-color: var(--dm-primary);
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.psp-tag:focus-visible {
  outline: 2px solid var(--dm-primary);
  outline-offset: 2px;
}
.psp-field-detail {
  margin-top: 12px;
  padding: 8px 12px;
  border: 1px solid var(--dm-border);
  border-radius: 4px;
}
.psp-issues,
.psp-rules {
  padding-left: 20px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.psp-error {
  color: var(--dm-error);
}
.psp-warning {
  color: var(--dm-warning);
}
</style>
