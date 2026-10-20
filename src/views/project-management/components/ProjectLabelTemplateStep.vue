<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import type {
  ProjectLabelTemplateForm,
  ProjectDetailDisplay,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";
import { getLabelTemplateMocks } from "@/views/label-management/mock-data";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectLabelTemplateForm;
  draft: import("../types").ProjectFormDraft;
  snapshot?: ProjectDetailDisplay;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive({ ...props.modelValue });

watch(
  () => props.modelValue,
  (value) => Object.assign(form, value),
  { deep: true },
);

const options = computed(() => {
  // 保存的模版可能已不在候选列表中，详情仍回显快照名称。
  if (props.mode === "view") {
    const template = props.snapshot?.labelTemplate;
    return template
      ? [
          {
            label: template.name,
            selectedLabel:
              template.modelMatch === "yes"
                ? t("projectManagement.createPage.labelTemplateMatchedOption", {
                    name: template.name,
                  })
                : template.name,
            value: template.name,
          },
        ]
      : [];
  }
  return getLabelTemplateMocks()
    .filter(
      (template) => template.category === props.draft.basic.projectTypeCategory,
    )
    .map((template) => ({
      label: template.name,
      selectedLabel:
        template.modelMatch === "yes"
          ? t("projectManagement.createPage.labelTemplateMatchedOption", {
              name: template.name,
            })
          : template.name,
      value: template.id,
    }));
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

/** 保存所选模版与模型匹配状态，后续详情保持创建时的快照。 */
function getSnapshot(): Partial<ProjectDetailDisplay> {
  const template = getLabelTemplateMocks().find(
    (item) => item.id === form.labelTemplateId,
  );
  return {
    labelTemplate: template
      ? { name: template.name, modelMatch: template.modelMatch }
      : undefined,
  };
}

defineExpose<ProjectStepExpose<ProjectLabelTemplateForm>>({
  validate,
  getForm,
  getSnapshot,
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
            t(
              mode === 'view'
                ? 'projectManagement.modal.scene.detailEmpty'
                : 'projectManagement.createPage.labelTemplatePlaceholder',
            )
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
