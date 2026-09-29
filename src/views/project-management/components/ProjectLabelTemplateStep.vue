<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import type {
  ProjectLabelTemplateForm,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";
import { getLabelTemplateMocks } from "@/views/label-management/mock-data";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectLabelTemplateForm;
  draft: import("../types").ProjectFormDraft;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive({ ...props.modelValue });

watch(
  () => props.modelValue,
  (value) => Object.assign(form, value),
  { deep: true },
);

const options = computed(() =>
  getLabelTemplateMocks()
    .filter(
      (template) => template.category === props.draft.basic.projectTypeCategory,
    )
    .map((template) => ({ label: template.name, value: template.id })),
);
const selectedTemplate = computed(() =>
  getLabelTemplateMocks().find(
    (template) => template.id === form.labelTemplateId,
  ),
);
const modelMatchHint = computed(() => {
  if (!selectedTemplate.value) return "";
  return t("projectManagement.createPage.labelTemplateModelMatch", {
    value: selectedTemplate.value.modelMatch === "yes" ? "是" : "否",
  });
});

const rules: Record<string, Rule[]> = {
  labelTemplateId: [
    {
      required: true,
      message: t("projectManagement.createPage.labelTemplateRequired"),
    },
  ],
};

async function validate(): Promise<void> {
  await formRef.value?.validate();
}

function getForm(): ProjectLabelTemplateForm {
  return { ...form };
}

defineExpose<ProjectStepExpose<ProjectLabelTemplateForm>>({
  validate,
  getForm,
});
</script>

<template>
  <a-form
    ref="formRef"
    :model="form"
    :rules="rules"
    layout="vertical"
    :disabled="mode === 'view'"
  >
    <a-form-item
      :label="t('projectManagement.createPage.labelTemplateSelect')"
      name="labelTemplateId"
      required
    >
      <div class="project-label-template-control">
        <a-select
          v-model:value="form.labelTemplateId"
          :options="options"
          :placeholder="
            t('projectManagement.createPage.labelTemplatePlaceholder')
          "
        />
        <span v-if="modelMatchHint" class="project-label-template-model-hint">
          {{ modelMatchHint }}
        </span>
      </div>
    </a-form-item>
  </a-form>
</template>

<style scoped>
.project-label-template-control {
  position: relative;
  width: 100%;
}
.project-label-template-model-hint {
  position: absolute;
  top: 50%;
  left: calc(100% + 12px);
  width: max-content;
  color: var(--dm-text-2);
  font-size: 14px;
  line-height: 1.5;
  transform: translateY(-50%);
}
@media (width <= 640px) {
  .project-label-template-model-hint {
    position: static;
    display: block;
    margin-top: 8px;
    transform: none;
  }
}
</style>
