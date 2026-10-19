<script setup lang="ts">
import { reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { FormInstance } from "ant-design-vue";
import DmProjectTypeSelector from "@/components/ProjectTypeSelector/index.vue";

export interface ConnectModelForm {
  apiKey: string;
  endpoint: string;
  name: string;
  projectTypeId?: number;
  purpose: string;
  supportsIteration: boolean;
}

export type ConnectModelSubmission = ConnectModelForm & {
  projectTypeId: number;
};

const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive<ConnectModelForm>({
  apiKey: "",
  endpoint: "",
  name: "",
  projectTypeId: undefined,
  purpose: "",
  supportsIteration: false,
});

/** 校验最新设计字段并返回独立表单副本。 */
async function submit(): Promise<ConnectModelSubmission> {
  await formRef.value?.validate();
  // 设计器由表单规则保证必选，此处显式收窄供请求类型使用。
  if (form.projectTypeId === undefined) {
    throw new Error(t("modelConfig.connectModal.requiredProjectType"));
  }
  return { ...form, projectTypeId: form.projectTypeId };
}
defineExpose({ submit });

/** 选择器单选模式收敛选中值；公共组件多选集合不应出现，出现时按未选择处理。 */
function handleProjectTypeSelect(value: number | number[]): void {
  form.projectTypeId = typeof value === "number" ? value : undefined;
}
</script>

<template>
  <div class="connect-model-form">
    <a-form
      ref="formRef"
      :model="form"
      layout="vertical"
      class="cmf-form"
      size="middle"
    >
      <a-form-item
        :label="t('modelConfig.connectModal.name')"
        name="name"
        :rules="[
          {
            required: true,
            message: t('modelConfig.connectModal.requiredName'),
          },
        ]"
        class="secondary-form-field"
      >
        <a-input
          v-model:value="form.name"
          :placeholder="t('modelConfig.connectModal.namePlaceholder')"
        />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.endpoint')"
        name="endpoint"
        :rules="[
          {
            required: true,
            message: t('modelConfig.connectModal.requiredEndpoint'),
          },
        ]"
        class="secondary-form-field--double"
      >
        <a-input
          v-model:value="form.endpoint"
          :placeholder="t('modelConfig.connectModal.endpointPlaceholder')"
        />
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
        :rules="[
          {
            required: true,
            message: t('modelConfig.connectModal.requiredProjectType'),
          },
        ]"
        class="secondary-form-field--double"
      >
        <DmProjectTypeSelector
          :model-value="form.projectTypeId"
          @update:model-value="handleProjectTypeSelect"
        />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.saltLearning')"
        class="secondary-form-field"
        ><a-switch v-model:checked="form.supportsIteration"
      /></a-form-item>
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

<style scoped lang="less">
.connect-model-form {
  width: 100%;
}
.cmf-form {
  width: 100%;
}
</style>
