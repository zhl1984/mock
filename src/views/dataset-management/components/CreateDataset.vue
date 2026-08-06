<script setup lang="ts">
import { reactive, ref } from "vue";

import { PlusOutlined, UploadOutlined } from "@ant-design/icons-vue";
import { message, type FormInstance, type UploadFile } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import { useI18n } from "vue-i18n";

import { createDatasetApi } from "@/api/dataset";
import {
  buildDatasetInput,
  type CreateDatasetFormValues,
  type DatasetType,
} from "@/views/dataset-management/components/create-dataset";

defineOptions({ name: "CreateDataset" });

type CreateDatasetModel = CreateDatasetFormValues & {
  files: UploadFile[];
};

const emit = defineEmits<{
  created: [];
}>();

const { t } = useI18n();
const formRef = ref<FormInstance>();
const visible = ref(false);
const submitting = ref(false);
const formModel = reactive<CreateDatasetModel>({
  description: "",
  files: [],
  name: "",
  type: undefined,
});

const typeOptions: Array<{ label: string; value: DatasetType }> = [
  {
    label: t("datasetManagement.create.types.pointCloud"),
    value: "3d-point-cloud",
  },
  {
    label: t("datasetManagement.create.types.dicom"),
    value: "dicom",
  },
];

const rules: Record<string, RuleObject[]> = {
  files: [
    {
      required: true,
      type: "array" as const,
      message: t("datasetManagement.create.validation.file"),
      trigger: "change",
      validator: (_rule: unknown, value: unknown) =>
        Array.isArray(value) && value.length > 0
          ? Promise.resolve()
          : Promise.reject(
              new Error(t("datasetManagement.create.validation.file")),
            ),
    },
  ],
  name: [
    {
      required: true,
      whitespace: true,
      message: t("datasetManagement.create.validation.name"),
      trigger: "blur",
    },
  ],
  type: [
    {
      required: true,
      message: t("datasetManagement.create.validation.type"),
      trigger: "change",
    },
  ],
};

/** 打开创建弹窗并保留干净的初始表单。 */
function handleOpen(): void {
  visible.value = true;
}

/** 重置所有临时输入，避免下次打开沿用上次文件和表单值。 */
function resetForm(): void {
  formModel.description = "";
  formModel.files = [];
  formModel.name = "";
  formModel.type = undefined;
  formRef.value?.clearValidate();
}

/** 关闭创建弹窗；提交期间禁止取消以避免重复状态切换。 */
function handleCancel(): void {
  if (submitting.value) {
    return;
  }

  visible.value = false;
  resetForm();
}

/** 阻止 Upload 自动发起请求，本期只保留本地单文件选择。 */
function handleBeforeUpload(): boolean {
  return false;
}

/** 校验表单并调用现有 API 创建数据集。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) {
    return;
  }

  try {
    await formRef.value?.validate();

    // 表单校验确保类型存在，此处分支保护独立调用和类型收窄边界。
    if (!formModel.type) {
      return;
    }

    submitting.value = true;
    await createDatasetApi(
      buildDatasetInput(
        {
          description: formModel.description,
          name: formModel.name,
          type: formModel.type,
        },
        Date.now(),
      ),
    );
    message.success(t("datasetManagement.create.feedback.success"));
    visible.value = false;
    resetForm();
    emit("created");
  } catch (error: unknown) {
    // Ant Design 表单校验错误由字段自身展示，API 错误才需要全局反馈。
    if (!(error && typeof error === "object" && "errorFields" in error)) {
      message.error(t("datasetManagement.create.feedback.error"));
    }
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <a-button type="primary" @click="handleOpen">
    <template #icon><PlusOutlined /></template>
    {{ t("datasetManagement.actions.create") }}
  </a-button>

  <a-modal
    v-model:open="visible"
    :cancel-text="t('datasetManagement.create.actions.cancel')"
    :confirm-loading="submitting"
    :mask-closable="!submitting"
    :ok-text="t('datasetManagement.create.actions.submit')"
    :title="t('datasetManagement.create.title')"
    :width="632"
    @cancel="handleCancel"
    @ok="handleSubmit"
  >
    <p class="create-dataset__description font-base m-b-16">
      {{ t("datasetManagement.create.description") }}
    </p>

    <a-form
      ref="formRef"
      :label-col="{ span: 24 }"
      :model="formModel"
      :rules="rules"
      :wrapper-col="{ span: 24 }"
      layout="vertical"
    >
      <a-form-item
        :label="t('datasetManagement.create.fields.name')"
        name="name"
      >
        <a-input
          v-model:value="formModel.name"
          :placeholder="t('datasetManagement.create.placeholders.name')"
          :maxlength="100"
        />
      </a-form-item>

      <a-form-item
        :label="t('datasetManagement.create.fields.description')"
        name="description"
      >
        <a-textarea
          v-model:value="formModel.description"
          :auto-size="{ minRows: 4, maxRows: 6 }"
          :maxlength="500"
          :placeholder="t('datasetManagement.create.placeholders.description')"
        />
      </a-form-item>

      <a-form-item
        :label="t('datasetManagement.create.fields.type')"
        name="type"
      >
        <a-select
          v-model:value="formModel.type"
          :options="typeOptions"
          :placeholder="t('datasetManagement.create.placeholders.type')"
        />
      </a-form-item>

      <a-form-item
        :label="t('datasetManagement.create.fields.file')"
        name="files"
      >
        <a-upload
          v-model:file-list="formModel.files"
          :before-upload="handleBeforeUpload"
          :max-count="1"
        >
          <a-button>
            <template #icon><UploadOutlined /></template>
            {{ t("datasetManagement.create.upload.select") }}
          </a-button>
        </a-upload>
        <div class="create-dataset__hint font-xs m-t-8">
          {{ t("datasetManagement.create.upload.hint") }}
        </div>
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<style scoped lang="less">
.create-dataset {
  &__description,
  &__hint {
    color: var(--dm-text-3);
  }

  &__description {
    padding-bottom: 16px;
    border-bottom: 1px solid var(--dm-border-2);
  }
}
</style>
