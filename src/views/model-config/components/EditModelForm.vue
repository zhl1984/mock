<script setup lang="ts">
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { reactive, ref, watch } from "vue";
import { ApiOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import type { FormInstance } from "ant-design-vue";

import DmProjectTypeSelector from "@/components/ProjectTypeSelector/index.vue";
import type { ModelRecord } from "@/views/model-config/types";

export interface EditModelForm {
  apiKey: string;
  designerIds: number[];
  endpoint: string;
  name: string;
  purpose: string;
  supportsIteration: boolean;
}

export type EditModelSubmission = EditModelForm;

const props = defineProps<{
  model: ModelRecord | null;
  readonly?: boolean;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const showConnectionUnavailable = ref(false);
const form = reactive<EditModelForm>({
  apiKey: "",
  designerIds: [],
  endpoint: "",
  name: "",
  purpose: "",
  supportsIteration: false,
});

/** 使用详情同名字段回填表单，不从标签或协议字段猜测关联设计器。 */
function applyModel(model: ModelRecord): void {
  showConnectionUnavailable.value = false;
  Object.assign(form, {
    apiKey: model.apiKey,
    designerIds: [...model.designerIds],
    endpoint: model.endpoint,
    name: model.name,
    purpose: model.description === DEFAULT_EMPTY_TEXT ? "" : model.description,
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

/** 地址变化后清除针对旧地址的测试提示。 */
watch(
  () => form.endpoint,
  () => {
    showConnectionUnavailable.value = false;
  },
);

/** 在真实测试接口可用前明确告知当前无法测试。 */
function handleTestConnection(): void {
  showConnectionUnavailable.value = true;
}

/** 修改模式校验关联设计器后返回独立表单副本。 */
async function submit(): Promise<EditModelSubmission> {
  await formRef.value?.validate();
  // 设计器为业务必选项，显式拦截空数组以避免覆盖已有关系。
  if (form.designerIds.length === 0) {
    throw new Error(t("modelConfig.connectModal.requiredProjectType"));
  }
  return { ...form, designerIds: [...form.designerIds] };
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
        <a-input v-model:value="form.name" disabled />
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
        <div class="emf-endpoint">
          <div class="emf-endpoint-row">
            <a-input v-model:value="form.endpoint" />
            <a-tooltip
              v-if="!props.readonly"
              :title="t('modelConfig.editModal.testConnection')"
            >
              <a-button
                class="icon-btn"
                :aria-label="t('modelConfig.editModal.testConnection')"
                @click="handleTestConnection"
              >
                <template #icon><ApiOutlined /></template>
              </a-button>
            </a-tooltip>
          </div>
          <div
            v-if="showConnectionUnavailable && !props.readonly"
            class="emf-test-message"
            role="status"
          >
            {{ t("modelConfig.editModal.testConnectionUnavailable") }}
          </div>
        </div>
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.apiKey')"
        class="secondary-form-field--double"
      >
        <a-input-password
          v-model:value="form.apiKey"
          :placeholder="t('modelConfig.connectModal.apiKeyPlaceholder')"
          autocomplete="new-password"
          disabled
        />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.projectType')"
        name="designerIds"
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
        <div class="emf-designer">
          <DmProjectTypeSelector
            v-model="form.designerIds"
            multiple
            :disabled="props.readonly"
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
          :rows="1"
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
.emf-endpoint-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.emf-endpoint-row .ant-input {
  flex: 1;
  min-width: 0;
}
.emf-test-message {
  margin-top: 4px;
  color: var(--dm-text-3);
}
</style>
