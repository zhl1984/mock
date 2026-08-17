<script setup lang="ts">
import { reactive, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  CheckOutlined,
  DeleteOutlined,
  PlusOutlined,
  RightOutlined,
} from "@ant-design/icons-vue";
import type { ModelRecord } from "@/views/model-config/types";

interface EditOutputLabel {
  code: string;
  locked: boolean;
  related: string;
}

export interface EditModelForm {
  apiKey: string;
  endpoint: string;
  labels: EditOutputLabel[];
  name: string;
  purpose: string;
  supportsIteration: boolean;
}

const props = defineProps<{
  model: ModelRecord | null;
  open: boolean;
}>();
const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "submit", value: EditModelForm): void;
}>();
const { t } = useI18n();
const form = reactive<EditModelForm>({
  apiKey: "",
  endpoint: "",
  labels: [],
  name: "",
  purpose: "",
  supportsIteration: false,
});
const modalBodyStyle = {
  maxHeight: "calc(100vh - 220px)",
  overflowY: "auto",
  paddingRight: "8px",
} as const;

/** 打开弹窗时根据模型卡片数据初始化表单，API 密钥始终保持空白。 */
function handleOpenChange(open: boolean): void {
  if (open && props.model) {
    Object.assign(form, {
      apiKey: "",
      endpoint: props.model.endpoint,
      labels: props.model.labels.map((code) => ({
        code,
        locked: true,
        related: "",
      })),
      name: props.model.name,
      purpose: props.model.description,
      supportsIteration: props.model.status === "ready",
    });
  }
}

watch(() => props.open, handleOpenChange);

/** 新增一行允许填写编码的模型输出标签。 */
function handleAddLabel(): void {
  form.labels.push({ code: "", locked: false, related: "" });
}

/** 删除当前模型输出标签行。 */
function handleRemoveLabel(index: number): void {
  form.labels.splice(index, 1);
}

/** 切换编辑模型的自迭代开启状态。 */
function handleToggleIteration(): void {
  form.supportsIteration = !form.supportsIteration;
}

/** 提交表单副本，避免父组件持有可被继续修改的响应式对象。 */
function handleSubmit(): void {
  emit("submit", {
    ...form,
    labels: form.labels.map((label) => ({ ...label })),
  });
  emit("update:open", false);
}

/** 关闭弹窗且不提交本次修改。 */
function handleCancel(): void {
  emit("update:open", false);
}
</script>

<template>
  <a-modal
    :open="props.open"
    :title="t('modelConfig.editModal.title')"
    :ok-text="t('modelConfig.editModal.save')"
    :cancel-text="t('modelConfig.connectModal.cancel')"
    :body-style="modalBodyStyle"
    width="800px"
    centered
    destroy-on-close
    @update:open="handleOpenChange"
    @ok="handleSubmit"
    @cancel="handleCancel"
  >
    <p class="modal-description">
      {{ t("modelConfig.editModal.description") }}
    </p>
    <a-form :model="form" layout="vertical" class="edit-form">
      <a-form-item
        :label="t('modelConfig.connectModal.name')"
        class="form-half"
        required
      >
        <a-input :value="form.name" size="large" disabled />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.protocol')"
        class="form-half"
        required
      >
        <a-select
          size="large"
          disabled
          :value="t('modelConfig.connectModal.protocolValue')"
          :options="[
            {
              label: t('modelConfig.connectModal.protocolValue'),
              value: 'HTTP JSON',
            },
          ]"
        />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.purpose')"
        class="form-full"
      >
        <a-textarea v-model:value="form.purpose" :rows="3" />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.endpoint')"
        class="form-full"
        required
      >
        <a-input :value="form.endpoint" size="large" disabled />
      </a-form-item>
      <a-form-item
        :label="t('modelConfig.connectModal.apiKey')"
        class="form-full"
      >
        <a-input-password
          v-model:value="form.apiKey"
          size="large"
          :placeholder="t('modelConfig.connectModal.apiKeyPlaceholder')"
          autocomplete="new-password"
        />
      </a-form-item>

      <div class="iteration-grid form-full">
        <div class="iteration-option">
          <strong>{{ t("modelConfig.connectModal.supportsIteration") }}</strong>
          <a-button size="large" disabled>
            {{ t("modelConfig.connectModal.support") }}
          </a-button>
        </div>
        <div class="iteration-option">
          <strong>{{ t("modelConfig.connectModal.enableIteration") }}</strong>
          <a-button
            :type="form.supportsIteration ? 'primary' : 'default'"
            size="large"
            :ghost="form.supportsIteration"
            @click="handleToggleIteration"
          >
            {{
              form.supportsIteration
                ? t("modelConfig.connectModal.enable")
                : t("modelConfig.connectModal.close")
            }}
          </a-button>
        </div>
      </div>

      <div class="labels-section form-full">
        <div class="labels-heading">
          <div>
            <strong>{{ t("modelConfig.connectModal.outputLabels") }}</strong>
            <span>{{
              t("modelConfig.connectModal.outputLabelsDescription")
            }}</span>
          </div>
          <a-button @click="handleAddLabel">
            <template #icon><PlusOutlined /></template>
            {{ t("modelConfig.connectModal.addLabel") }}
          </a-button>
        </div>

        <div
          v-for="(label, index) in form.labels"
          :key="`${label.code}-${index}`"
          class="label-entry"
        >
          <div class="label-row">
            <a-input
              v-model:value="label.code"
              size="large"
              :disabled="label.locked"
              :placeholder="t('modelConfig.connectModal.labelCode')"
            />
            <a-input
              :value="label.related"
              size="large"
              disabled
              :placeholder="t('modelConfig.connectModal.relatedLabel')"
            />
            <a-button
              :aria-label="t('modelConfig.connectModal.relatedLabel')"
              disabled
            >
              <RightOutlined />
            </a-button>
            <a-button
              type="text"
              :aria-label="t('modelConfig.connectModal.selectLabel')"
            >
              <CheckOutlined />
            </a-button>
            <a-button
              type="text"
              danger
              :aria-label="t('modelConfig.connectModal.deleteLabel')"
              @click="handleRemoveLabel(index)"
            >
              <DeleteOutlined />
            </a-button>
          </div>
        </div>
      </div>
    </a-form>
  </a-modal>
</template>

<style scoped lang="less">
.modal-description {
  margin: 0 0 14px;
  color: var(--dm-text-2);
}
.edit-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}
.form-half,
.form-full {
  min-width: 0;
}
.form-full {
  grid-column: 1 / -1;
}
.iteration-grid {
  display: flex;
  gap: 16px;
  margin: 2px 0 18px;
}
.iteration-option {
  display: grid;
  gap: 8px;
  align-content: start;
  width: 1.12rem;
}
.iteration-option .ant-btn {
  width: 100%;
}
.iteration-option strong,
.labels-heading strong {
  color: var(--dm-text);
}
.labels-heading {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  margin-bottom: 12px;
}
.labels-heading > div {
  display: grid;
  gap: 5px;
}
.labels-heading span,
.label-tree-heading span {
  color: var(--dm-text-3);
  font-size: 0.12rem;
}
.label-entry + .label-entry {
  margin-top: 8px;
}
.label-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 36px 36px 36px;
  gap: 8px;
  align-items: center;
}
.label-row .ant-btn {
  height: 40px;
  padding: 0;
}
.label-row .ant-btn:not(:last-child):not(:disabled) {
  border: 1px solid var(--dm-primary-border);
  color: var(--dm-link);
}
.label-row .ant-btn-dangerous {
  border-color: var(--dm-error-border);
  color: var(--dm-error);
}
@media (max-width: 720px) {
  .edit-form {
    grid-template-columns: 1fr;
  }
  .form-full {
    grid-column: auto;
  }
  .iteration-grid {
    flex-wrap: wrap;
  }
  .label-row {
    grid-template-columns: 1fr 1fr 32px 32px 32px;
  }
}
</style>
