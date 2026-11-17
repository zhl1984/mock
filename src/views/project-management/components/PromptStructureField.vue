<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { JsonValue } from "@/api/llm-image-project/types";
import type { PromptPreviewField } from "@/api/llm-image-project/prompt-preview";
import llmImageForm from "@/locales/messages/llm-image-form";

const props = defineProps<{ field: PromptPreviewField }>();
const { t } = useI18n({
  useScope: "local",
  messages: { "zh-CN": { llmImageForm } },
});
// 枚举完全使用模型响应，不为用户补充“未知”，也不映射道路字段中文别名。
const options = computed(() => (props.field.enumValues ?? []).map(formatValue));
const example = computed(() =>
  props.field.example === undefined
    ? undefined
    : formatValue(props.field.example),
);
/** 文本、示例和枚举仅作为转义内容显示，不能作为HTML或脚本执行。 */
function formatValue(value: JsonValue): string {
  return typeof value === "string" ? value || '""' : JSON.stringify(value);
}
</script>

<template>
  <div class="prompt-structure-field">
    <div class="psf-heading flex-between gap-8">
      <span :title="field.path"
        >{{ field.name
        }}<span v-if="field.required" class="psf-required"> *</span></span
      >
      <span class="psf-type font-xs">{{ field.type }}</span>
    </div>
    <p v-if="field.path" class="psf-type font-xs m-0">{{ field.path }}</p>
    <p v-if="field.description" class="psf-description font-sm">
      {{ field.description }}
    </p>
    <div v-if="options.length" class="flex flex-wrap gap-8 m-t-8">
      <span
        v-for="(option, index) in options"
        :key="index"
        class="psf-enum font-sm"
        >{{ option }}</span
      >
    </div>
    <p v-if="example !== undefined" class="psf-description font-sm">
      {{ t("llmImageForm.previewExampleValue") }}: {{ example }}
    </p>
    <div v-if="field.children?.length" class="psf-children">
      <PromptStructureField
        v-for="(child, index) in field.children"
        :key="index"
        :field="child"
      />
    </div>
  </div>
</template>

<style scoped>
.prompt-structure-field {
  min-width: 0;
  padding: 8px 0;
  overflow-wrap: anywhere;
}
.psf-heading {
  align-items: start;
}
.psf-type {
  color: var(--dm-text-3);
}
.psf-description {
  margin: 8px 0 0;
  white-space: pre-wrap;
  line-height: 1.8;
}
.psf-enum {
  max-width: 100%;
  padding: 2px 8px;
  border: 1px solid var(--dm-border);
  border-radius: 16px;
  white-space: pre-wrap;
}
.psf-children {
  margin-top: 8px;
  padding-left: 12px;
  border-left: 1px solid var(--dm-border);
}
.psf-required {
  color: var(--dm-error);
}
</style>
