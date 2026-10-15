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
async function submit(): Promise<ConnectModelForm> {
  await formRef.value?.validate();
  return { ...form };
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
        class="cmf-field--short"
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
        class="cmf-field--short"
      >
        <a-input
          v-model:value="form.endpoint"
          :placeholder="t('modelConfig.connectModal.endpointPlaceholder')"
        />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.apiKey')"
        class="cmf-field--short"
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
      >
        <DmProjectTypeSelector v-model="form.projectTypeId" />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.saltLearning')"
        class="cmf-field--short"
        ><a-switch v-model:checked="form.supportsIteration"
      /></a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.modelDescription')"
        class="cmf-field--short"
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
.cmf-field--short {
  width: 33.3333%;
}
:deep(.ant-form-item-label > label) {
  color: var(--dm-text);
  font-weight: 600;
}
@media (width <= 640px) {
  .cmf-field--short {
    width: 100%;
  }
}
</style>
