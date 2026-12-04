<script setup lang="ts">
import { reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { FormInstance } from "ant-design-vue";
import DmProjectTypeSelector from "@/components/ProjectTypeSelector/index.vue";

export interface ConnectModelForm {
  apiKey: string;
  designerIds: number[];
  endpoint: string;
  name: string;
  purpose: string;
  supportsIteration: boolean;
}

export type ConnectModelSubmission = ConnectModelForm;

const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive<ConnectModelForm>({
  apiKey: "",
  designerIds: [],
  endpoint: "",
  name: "",
  purpose: "",
  supportsIteration: false,
});

/** 校验最新设计字段并返回独立表单副本。 */
async function submit(): Promise<ConnectModelSubmission> {
  await formRef.value?.validate();
  // 设计器为业务必选项，显式拦截空数组以避免提交无关联模型。
  if (form.designerIds.length === 0) {
    throw new Error(t("modelConfig.connectModal.requiredProjectType"));
  }
  return { ...form, designerIds: [...form.designerIds] };
}
defineExpose({ submit });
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
        name="designerIds"
        :rules="[
          {
            required: true,
            message: t('modelConfig.connectModal.requiredProjectType'),
          },
        ]"
        class="secondary-form-field--double"
      >
        <DmProjectTypeSelector v-model="form.designerIds" multiple />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.saltAutonomousLearning')"
        class="secondary-form-field cmf-salt"
        ><a-switch v-model:checked="form.supportsIteration"
      /></a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.modelDescription')"
        class="secondary-form-field"
      >
        <a-textarea
          v-model:value="form.purpose"
          :placeholder="t('modelConfig.connectModal.purposePlaceholder')"
          :rows="1"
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
.cmf-form .cmf-salt :deep(.ant-form-item-row) {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}
.cmf-form .cmf-salt :deep(.ant-form-item-label),
.cmf-form .cmf-salt :deep(.ant-form-item-control) {
  flex: 0 1 auto;
  width: auto;
  padding: 0;
}
</style>
