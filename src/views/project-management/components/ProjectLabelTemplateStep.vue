<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import type {
  ProjectLabelTemplateForm,
  ProjectDetailDisplay,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";
import {
  getLabelTemplateMocks,
  type LabelTemplateMock,
} from "@/views/label-management/mock-data";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectLabelTemplateForm;
  draft: import("../types").ProjectFormDraft;
  snapshot?: ProjectDetailDisplay;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive({ ...props.modelValue });

const templates = shallowRef<LabelTemplateMock[]>([]);
const loading = ref(false);
const loadFailed = ref(false);

/** 选项从项目文件加载，详情模式继续使用已保存快照。 */
async function loadTemplates(): Promise<void> {
  if (props.mode === "view") return;
  loading.value = true;
  try {
    templates.value = await getLabelTemplateMocks();
    loadFailed.value = false;
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(loadTemplates);

watch(
  () => props.modelValue,
  (value) => Object.assign(form, value),
  { deep: true },
);

const options = computed(() => {
  // 保存的模板可能已不在候选列表中，详情仍回显快照名称。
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
            value: template.id ?? template.name,
          },
        ]
      : [];
  }
  return templates.value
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

/** 模板选项加载成功后才允许提交对应 ID。 */
async function validate(): Promise<void> {
  if (loading.value || loadFailed.value) {
    throw new Error(t("common.mockLoadFailed"));
  }
  await formRef.value?.validate();
}

function getForm(): ProjectLabelTemplateForm {
  return { ...form };
}

/** 保留所选模板的稳定ID，名称与模型匹配状态仅作详情显示。 */
function getSnapshot(): Partial<ProjectDetailDisplay> {
  const template = templates.value.find(
    (item) => item.id === form.labelTemplateId,
  );
  return {
    labelTemplate: template
      ? {
          id: template.id,
          name: template.name,
          modelMatch: template.modelMatch,
        }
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
      <p v-if="loadFailed" role="alert">
        {{ t("common.mockLoadFailed") }}
        <a-button type="link" @click="loadTemplates">{{
          t("common.mockReload")
        }}</a-button>
      </p>
      <div class="project-label-template-control">
        <a-select
          v-model:value="form.labelTemplateId"
          :loading="loading"
          :disabled="loading || loadFailed"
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
