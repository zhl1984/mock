<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import { FolderOpenOutlined, UploadOutlined } from "@ant-design/icons-vue";
import { message, type FormInstance, type UploadFile } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import { useI18n } from "vue-i18n";
import { onBeforeRouteLeave } from "vue-router";
import {
  createDatasetImportApi,
  getDatasetUploadSessionApi,
  getDatasetTypesApi,
  type DatasetTypeOption,
  type DatasetUploadSessionSummary,
} from "@/api/dataset";
import { hashFile } from "@/composables/upload/file-hash";
import { useUpload } from "@/composables/upload";
import {
  buildDatasetImportInput,
  buildDatasetPreparationKey,
  createClientRequestId,
  getAllowedDatasetFileExtensions,
  getDefaultDatasetFormat,
  isDatasetFileExtensionAllowed,
  isDatasetFileSizeAllowed,
  validateDatasetName,
  type CreateDatasetFormValues,
  type DatasetNameValidationError,
} from "./create-dataset";
import { formatFileSize } from "@/utils/format";

defineOptions({ name: "CreateDataset" });
type CreateDatasetModel = CreateDatasetFormValues & { files: UploadFile[] };
type UploadStatus = "creating" | "error" | "hashing" | "idle";
type PendingPreparation = {
  clientRequestId: string;
  key: string;
  sha256: string;
};
const emit = defineEmits<{ cancel: []; created: [] }>();
const { t } = useI18n();
const { addDatasetUpload } = useUpload();
const formRef = ref<FormInstance>();
const submitting = ref(false);
const loadingOptions = ref(false);
const uploadBytes = ref(0);
const uploadPercent = ref(0);
const uploadStatus = ref<UploadStatus>("idle");
const pendingPreparation = ref<PendingPreparation>();
const datasetTypes = ref<DatasetTypeOption[]>([]);
const formModel = reactive<CreateDatasetModel>({
  description: "",
  files: [],
  name: "",
  dataType: undefined,
  dataFormat: undefined,
});
const typeOptions = computed(() =>
  datasetTypes.value.map(({ code, name }) => ({ label: name, value: code })),
);
const formatOptions = computed(
  () =>
    datasetTypes.value
      .find(({ code }) => code === formModel.dataType)
      ?.formats.map(({ code, name }) => ({ label: name, value: code })) ?? [],
);
const selectedFormat = computed(() =>
  datasetTypes.value
    .find(({ code }) => code === formModel.dataType)
    ?.formats.find(({ code }) => code === formModel.dataFormat),
);
const allowedFileExtensions = computed(() =>
  getAllowedDatasetFileExtensions(selectedFormat.value?.fileExtensions ?? []),
);
const uploadAccept = computed(() => {
  return allowedFileExtensions.value
    .map((extension) => `.${extension}`)
    .join(",");
});
const uploadHint = computed(() => {
  return t("datasetManagement.create.upload.extensionsAndSizeHint", {
    formats: allowedFileExtensions.value
      .map((extension) => `.${extension}`)
      .join("、"),
  });
});
const uploadProgressStatus = computed(() =>
  uploadStatus.value === "error" ? "exception" : "active",
);
const uploadStatusText = computed(() => {
  if (uploadStatus.value === "error")
    return t("datasetManagement.create.upload.failed");
  if (uploadStatus.value === "creating")
    return t("datasetManagement.create.upload.creating");
  return t("datasetManagement.create.upload.hashing");
});
const datasetNameValidationKeys = {
  characters: "datasetManagement.create.validation.nameCharacters",
  length: "datasetManagement.create.validation.nameLength",
  numeric: "datasetManagement.create.validation.nameNumeric",
  required: "datasetManagement.create.validation.name",
  surroundingWhitespace:
    "datasetManagement.create.validation.nameSurroundingWhitespace",
} as const satisfies Record<DatasetNameValidationError, string>;

/** 将数据集名称业务校验结果转换为表单字段提示。 */
function validateDatasetNameField(
  _rule: RuleObject,
  value: unknown,
): Promise<void> {
  const error = validateDatasetName(typeof value === "string" ? value : "");
  return error
    ? Promise.reject(new Error(t(datasetNameValidationKeys[error])))
    : Promise.resolve();
}

const rules: Record<string, RuleObject[]> = {
  name: [
    {
      validator: validateDatasetNameField,
      trigger: "blur",
    },
  ],
  dataType: [
    {
      required: true,
      message: t("datasetManagement.create.validation.type"),
      trigger: "change",
    },
  ],
  files: [
    {
      required: true,
      type: "array",
      message: t("datasetManagement.create.validation.file"),
      trigger: "change",
    },
    {
      trigger: "change",
      validator: (_rule: unknown, value: unknown) => {
        const uploadFile: UploadFile | undefined = Array.isArray(value)
          ? value[0]
          : undefined;
        const fileName = uploadFile?.originFileObj?.name ?? uploadFile?.name;
        if (!fileName) {
          return Promise.reject(
            new Error(t("datasetManagement.create.validation.file")),
          );
        }
        if (
          !isDatasetFileExtensionAllowed(fileName, allowedFileExtensions.value)
        ) {
          return Promise.reject(
            new Error(
              t("datasetManagement.create.validation.fileFormat", {
                formats: allowedFileExtensions.value
                  .map((extension) => `.${extension}`)
                  .join("、"),
              }),
            ),
          );
        }
        const fileSize = uploadFile.originFileObj?.size ?? uploadFile.size;
        return typeof fileSize === "number" &&
          isDatasetFileSizeAllowed(fileSize)
          ? Promise.resolve()
          : Promise.reject(
              new Error(t("datasetManagement.create.validation.fileSize")),
            );
      },
    },
  ],
};

/** 加载后端允许的数据类型及对应导入格式。 */
async function loadDatasetTypes(): Promise<void> {
  loadingOptions.value = true;
  try {
    const response = await getDatasetTypesApi();
    if (response.code !== "0") throw new Error(response.message);
    datasetTypes.value = response.data ?? [];
  } catch {
    message.error(t("datasetManagement.create.feedback.optionsError"));
  } finally {
    loadingOptions.value = false;
  }
}
/** 重置创建页内所有临时状态。 */
function resetForm(): void {
  Object.assign(formModel, {
    description: "",
    files: [],
    name: "",
    dataType: undefined,
    dataFormat: undefined,
  });
  pendingPreparation.value = undefined;
  uploadBytes.value = 0;
  uploadPercent.value = 0;
  uploadStatus.value = "idle";
  formRef.value?.clearValidate();
}
/** 非提交期间清理表单并通知页面返回列表。 */
function handleCancel(): void {
  if (!submitting.value) {
    resetForm();
    emit("cancel");
  }
}
/** 阻止 Upload 自动上传，统一由提交流程直传。 */
function handleBeforeUpload(): boolean {
  return false;
}
/** 上传或启动尚未结束时阻止页面被无提示刷新或关闭。 */
function handleBeforeUnload(event: BeforeUnloadEvent): void {
  if (!submitting.value) return;
  event.preventDefault();
  event.returnValue = "";
}

/** 将当前异常转换为创建流程中可操作的用户提示。 */
function getSubmitErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return t("datasetManagement.create.feedback.error");
}

/** INITIALIZING 会话轮询到可上传状态，异常终态立即停止等待。 */
async function resolveUploadSession(
  importId: number,
  initialSession: DatasetUploadSessionSummary,
): Promise<DatasetUploadSessionSummary> {
  let session = initialSession;
  while (session.status === "INITIALIZING") {
    await new Promise((resolve) => window.setTimeout(resolve, 2_000));
    session = await getDatasetUploadSessionApi(importId);
  }
  // 创建流程只允许把可上传会话交给 Uppy，其他状态需要用户重新处理。
  if (session.status !== "UPLOADING") {
    throw new Error(t("datasetManagement.create.feedback.error"));
  }
  return session;
}

/** 校验文件、创建 Multipart 会话并交给全局上传管理器。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  try {
    await formRef.value?.validate();
    const file = formModel.files[0]?.originFileObj;
    if (!formModel.dataType || !file) return;
    // 所选数据类型必须包含后端允许的导入格式，否则不能创建导入记录。
    if (!formModel.dataFormat) {
      message.error(t("datasetManagement.create.validation.format"));
      return;
    }
    submitting.value = true;
    const values = {
      ...formModel,
      dataType: formModel.dataType,
      dataFormat: formModel.dataFormat,
    };
    const preparationKey = buildDatasetPreparationKey(values, file);
    let preparation = pendingPreparation.value;

    // 同一页面内表单和 File 未变化时复用 SHA-256 与 clientRequestId。
    if (!preparation || preparation.key !== preparationKey) {
      const clientRequestId = createClientRequestId();
      uploadStatus.value = "hashing";
      const sha256 = await hashFile(clientRequestId, file, (progress) => {
        uploadBytes.value = progress.loaded;
        uploadPercent.value = progress.percent;
      });
      preparation = { clientRequestId, key: preparationKey, sha256 };
      pendingPreparation.value = preparation;
    }

    uploadStatus.value = "creating";
    const response = await createDatasetImportApi(
      buildDatasetImportInput(
        values,
        file,
        preparation.clientRequestId,
        preparation.sha256,
      ),
    );
    if (String(response.code) !== "0")
      throw new Error(
        response.message || t("datasetManagement.create.feedback.error"),
      );
    if (!response.data?.uploadSession || response.data.importId == null)
      throw new Error(t("datasetManagement.create.feedback.error"));
    const session = await resolveUploadSession(
      response.data.importId,
      response.data.uploadSession,
    );
    addDatasetUpload({
      datasetId: response.data.datasetId,
      datasetName: values.name.trim(),
      file,
      importId: response.data.importId,
      session,
    });
    message.success(t("datasetManagement.create.feedback.success"));
    resetForm();
    emit("created");
  } catch (error: unknown) {
    if (!(error && typeof error === "object" && "errorFields" in error)) {
      uploadStatus.value = "error";
      message.error(getSubmitErrorMessage(error));
    }
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  window.addEventListener("beforeunload", handleBeforeUnload);
  void loadDatasetTypes();
});
onBeforeUnmount(() =>
  window.removeEventListener("beforeunload", handleBeforeUnload),
);

// 创建任务尚未交给全局上传管理器时禁止路由离开，避免丢失本地文件和 Hash 状态。
onBeforeRouteLeave(() => !submitting.value);

watch(
  () => formModel.dataType,
  () => {
    formModel.dataFormat = getDefaultDatasetFormat(formatOptions.value);
    // 类型变化后重新校验现有文件，防止沿用不兼容的源文件。
    if (formModel.files.length > 0) {
      void formRef.value?.validateFields(["files"]).catch(() => undefined);
    }
  },
);
</script>

<template>
  <section class="create-dataset-panel">
    <header class="cdp-header">
      <DmAppFormHeader mode="create">
        <template #icon><UploadOutlined /></template>
        <template #title>{{ t("datasetManagement.create.title") }}</template>
        <template #subtitle>
          {{ t("datasetManagement.create.description") }}
        </template>
      </DmAppFormHeader>
    </header>
    <div class="cdp-body">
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
          ><a-input
            v-model:value="formModel.name"
            :maxlength="50"
            :placeholder="t('datasetManagement.create.placeholders.name')"
            size="large"
        /></a-form-item>
        <a-form-item
          :label="t('datasetManagement.create.fields.type')"
          name="dataType"
          ><a-select
            v-model:value="formModel.dataType"
            :loading="loadingOptions"
            :options="typeOptions"
            :placeholder="t('datasetManagement.create.placeholders.type')"
            size="large"
        /></a-form-item>
        <a-form-item
          :label="t('datasetManagement.create.fields.file')"
          name="files"
          ><a-upload-dragger
            v-model:file-list="formModel.files"
            :accept="uploadAccept"
            :before-upload="handleBeforeUpload"
            class="cdp-upload"
            :max-count="1"
          >
            <div class="cdp-upload-select">
              <FolderOpenOutlined class="cdp-upload-icon" />
              <span>{{ t("datasetManagement.create.upload.select") }}</span>
            </div>
          </a-upload-dragger>
          <div class="create-dataset__hint font-xs m-t-8">
            {{ uploadHint }}
          </div>
          <div
            v-if="uploadStatus !== 'idle'"
            class="create-dataset__progress m-t-12"
          >
            <div class="create-dataset__progress-meta font-xs flex-between">
              <span>{{ uploadStatusText }}</span>
              <span>
                {{ formatFileSize(uploadBytes) }} /
                {{
                  formatFileSize(formModel.files[0]?.originFileObj?.size ?? 0)
                }}
              </span>
            </div>
            <a-progress
              :percent="uploadPercent"
              :status="uploadProgressStatus"
              size="small"
            />
          </div>
        </a-form-item>
        <a-form-item
          :label="t('datasetManagement.create.fields.description')"
          name="description"
          ><a-textarea
            v-model:value="formModel.description"
            :auto-size="{ minRows: 5, maxRows: 8 }"
            :maxlength="2000"
            :placeholder="
              t('datasetManagement.create.placeholders.description')
            "
            size="large"
        /></a-form-item>
      </a-form>
    </div>
    <footer class="cdp-footer">
      <a-button :disabled="submitting" @click="handleCancel">
        {{ t("datasetManagement.create.actions.cancel") }}
      </a-button>
      <a-button type="primary" :loading="submitting" @click="handleSubmit">
        {{ t("datasetManagement.create.actions.submit") }}
      </a-button>
    </footer>
  </section>
</template>

<style scoped lang="less">
.create-dataset-panel {
  display: flex;
  width: 100%;
  min-height: 100%;
  flex-direction: column;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.cdp-header {
  padding: 20px;
}

.cdp-header :deep(.afh-icon) {
  width: 48px;
  height: 48px;
}

.cdp-body {
  width: min(1180px, 100%);
  flex: 1;
  padding: 20px 20px 40px;
}

.cdp-body :deep(.ant-form-item) {
  margin-bottom: 24px;
}

.cdp-body :deep(.ant-form-item:last-child) {
  margin-bottom: 0;
}

.cdp-footer {
  display: flex;
  flex: 0 0 auto;
  justify-content: flex-start;
  gap: 8px;
  padding: 0 20px 20px;
}

.cdp-footer :deep(.ant-btn) {
  min-width: 80px;
}

.create-dataset__hint {
  color: var(--dm-text-3);
}

.create-dataset__progress-meta {
  color: var(--dm-text-3);
}

.cdp-upload :deep(.ant-upload-drag) {
  min-height: 52px;
  border-color: var(--dm-border);
  background: var(--dm-fill-4);
}

.cdp-upload :deep(.ant-upload-btn) {
  padding: 12px 16px;
}

.cdp-upload-select {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--dm-text-2);
  font-weight: 500;
  text-align: left;
}

.cdp-upload-icon {
  color: var(--dm-primary);
  font-size: 20px;
}

@media (width <= 768px) {
  .cdp-header {
    padding-top: 24px;
  }
}
</style>
