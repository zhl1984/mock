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
    .map((template) => ({
      label: template.name,
      selectedLabel:
        template.modelMatch === "yes"
          ? `${template.name}-已匹配模型标签`
          : template.name,
      value: template.id,
    })),
);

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
          option-label-prop="label"
          :placeholder="
            t('projectManagement.createPage.labelTemplatePlaceholder')
          "
        >
          <a-select-option
            v-for="option in options"
            :key="option.value"
            :value="option.value"
            :label="option.selectedLabel"
          >
            {{ option.label }}
          </a-select-option>
        </a-select>
      </div>
    </a-form-item>
  </a-form>
</template>

<style scoped>
.project-label-template-control {
  width: 100%;
}
</style>
