<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import llmImageForm from "@/locales/messages/llm-image-form";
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
  snapshot?: Pick<ProjectDetailDisplay, "labelTemplate">;
}>();
const emit = defineEmits<{
  (event: "update:modelValue", value: ProjectLabelTemplateForm): void;
}>();
const { t } = useI18n({
  useScope: "local",
  messages: { "zh-CN": { llmImageForm } },
});
// 只有本轮大模型图像类型允许无模板，传统项目保留必选。
const optionalTemplate = computed(
  () => props.draft.basic.projectType === "llm-image-annotation",
);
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

// 显式选择模板后才开放对应关系编辑，不按名称自动匹配。
watch(form, () => emit("update:modelValue", { ...form }));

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
      (template) =>
        template.category ===
        (optionalTemplate.value
          ? "image"
          : props.draft.basic.projectTypeCategory),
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

const rules = computed<Record<string, Rule[]>>(() => ({
  labelTemplateId: [
    {
      required: !optionalTemplate.value,
      message: t("projectManagement.createPage.labelTemplateRequired"),
    },
    {
      // 类型切换后的旧值不能绕过图像候选范围；无模板仍合法。
      validator: async (_rule, value: string | undefined) => {
        if (
          optionalTemplate.value &&
          value &&
          !options.value.some((option) => option.value === value)
        ) {
          throw new Error(t("llmImageForm.templateIncompatible"));
        }
      },
    },
  ],
}));

/** 模板选项加载成功后才允许提交对应 ID。 */
async function validate(): Promise<void> {
  // 无模板不依赖选项服务成功；已选择模板仍要求完整加载。
  if (optionalTemplate.value && !form.labelTemplateId) return;
  if (loading.value || loadFailed.value) {
    throw new Error(t("common.mockLoadFailed"));
  }
  await formRef.value?.validate();
}

/** 模板关联可以为空，不能据此丢弃模型原类别。 */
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
      :required="!optionalTemplate"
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
          :allow-clear="optionalTemplate"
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
    <slot name="llm-template" />
  </a-form>
</template>

<style scoped>
.project-label-template-control {
  width: 100%;
}
</style>
