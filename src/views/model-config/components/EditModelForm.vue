<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { FormInstance } from "ant-design-vue";

import DmProjectTypeSelector from "@/components/ProjectTypeSelector/index.vue";
import type { ModelRecord } from "@/views/model-config/types";

export interface EditModelForm {
  apiKey: string;
  endpoint: string;
  name: string;
  projectTypeId?: number;
  purpose: string;
  supportsIteration: boolean;
}

export type EditModelSubmission = EditModelForm & {
  projectTypeId: number;
};

const props = defineProps<{
  model: ModelRecord | null;
  readonly?: boolean;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive<EditModelForm>({
  apiKey: "",
  endpoint: "",
  name: "",
  projectTypeId: undefined,
  purpose: "",
  supportsIteration: false,
});

/** 使用详情同名字段回填表单，不从标签或协议字段猜测关联设计器。 */
function applyModel(model: ModelRecord): void {
  Object.assign(form, {
    apiKey: model.apiKey,
    endpoint: model.endpoint,
    name: model.name,
    projectTypeId: model.projectTypeId,
    purpose: model.description === "-" ? "" : model.description,
    supportsIteration: model.selfIterationEnabled,
  });
  formRef.value?.clearValidate();
}

watch(
  () => props.model,
  (model) => {
    if (model) applyModel(model);
  },
  { immediate: true },
);

/** 选择器单选模式收敛选中值；公共组件多选集合不应出现，出现时按未选择处理。 */
function handleProjectTypeSelect(value: number | number[]): void {
  form.projectTypeId = typeof value === "number" ? value : undefined;
}

/** 修改模式校验关联设计器后返回独立表单副本。 */
async function submit(): Promise<EditModelSubmission> {
  await formRef.value?.validate();
  if (form.projectTypeId === undefined) {
    throw new Error(t("modelConfig.connectModal.requiredProjectType"));
  }
  return { ...form, projectTypeId: form.projectTypeId };
}

defineExpose({ submit });
</script>

<template>
  <div class="edit-model-form">
    <a-form
      ref="formRef"
      :model="form"
      layout="vertical"
      class="emf-form"
      size="middle"
      :disabled="props.readonly"
    >
      <a-form-item
        :label="t('modelConfig.connectModal.name')"
        name="name"
        :rules="
          props.readonly
            ? []
            : [
                {
                  required: true,
                  message: t('modelConfig.connectModal.requiredName'),
                },
              ]
        "
        class="secondary-form-field"
      >
        <a-input v-model:value="form.name" />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.endpoint')"
        name="endpoint"
        :rules="
          props.readonly
            ? []
            : [
                {
                  required: true,
                  message: t('modelConfig.connectModal.requiredEndpoint'),
                },
              ]
        "
        class="secondary-form-field--double"
      >
        <a-input v-model:value="form.endpoint" />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.apiKey')"
        class="secondary-form-field--double"
      >
        <a-input-password
          v-model:value="form.apiKey"
          :placeholder="t('modelConfig.connectModal.apiKeyPlaceholder')"
          autocomplete="new-password"
        />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.projectType')"
        name="projectTypeId"
        :rules="
          props.readonly
            ? []
            : [
                {
                  required: true,
                  message: t('modelConfig.connectModal.requiredProjectType'),
                },
              ]
        "
        class="secondary-form-field--double"
      >
        <div
          class="emf-designer"
          :class="{ 'emf-designer--readonly': props.readonly }"
        >
          <DmProjectTypeSelector
            :model-value="form.projectTypeId"
            @update:model-value="handleProjectTypeSelect"
          />
        </div>
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.saltLearning')"
        class="secondary-form-field"
      >
        <a-switch v-model:checked="form.supportsIteration" />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.modelDescription')"
        class="secondary-form-field"
      >
        <a-textarea
          v-model:value="form.purpose"
          :rows="2"
          :placeholder="t('modelConfig.connectModal.purposePlaceholder')"
        />
      </a-form-item>
    </a-form>
  </div>
</template>

<style scoped>
.edit-model-form,
.emf-form {
  width: 100%;
}

.emf-designer--readonly {
  pointer-events: none;
}
</style>
