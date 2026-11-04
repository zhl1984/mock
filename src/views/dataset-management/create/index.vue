<script setup lang="ts">
import SemanticImportForm from "../components/SemanticImportForm.vue";
import { computed, inject, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { message, type UploadFile } from "ant-design-vue";
import type { FormInstance } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import { CloseOutlined, UploadOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import {
  createDatasetImportApi,
  getDatasetTypesApi,
  startDatasetImportApi,
  type DatasetTypeOption,
} from "@/api/dataset";
import {
  buildDatasetImportInput,
  getDefaultDatasetFormat,
  isDatasetFileExtensionAllowed,
  uploadDatasetSource,
  type CreateDatasetFormValues,
} from "@/views/dataset-management/components/create-dataset";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

const submitting = ref(false);
const designImport = ref(true);
const loadingOptions = ref(false);
const formRef = ref<FormInstance>();
const datasetTypes = ref<DatasetTypeOption[]>([]);

/** 创建数据集表单，字段与既有创建弹窗一致。 */
const formModel = reactive<CreateDatasetFormValues & { files: UploadFile[] }>({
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
const uploadAccept = computed(() => {
  const extensions = selectedFormat.value?.fileExtensions ?? [];
  return extensions.length > 0
    ? extensions.map((extension) => `.${extension}`).join(",")
    : undefined;
});
/** 已选文件的展示名与是否存在，用于上传框的文件态展示。 */
const uploadFile = computed(() => formModel.files[0]);
const uploadFileName = computed(
  () => uploadFile.value?.originFileObj?.name ?? uploadFile.value?.name ?? "",
);

const rules: Record<string, RuleObject[]> = {
  name: [
    {
      required: true,
      whitespace: true,
      message: t("datasetManagement.create.validation.name"),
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
      validator: (_rule: unknown, value: unknown) => {
        const file = Array.isArray(value) ? value[0] : undefined;
        const fileName = file?.originFileObj?.name ?? file?.name;
        if (!fileName) {
          return Promise.reject(
            new Error(t("datasetManagement.create.validation.file")),
          );
        }
        const extensions = selectedFormat.value?.fileExtensions ?? [];
        return isDatasetFileExtensionAllowed(fileName, extensions)
          ? Promise.resolve()
          : Promise.reject(
              new Error(
                t("datasetManagement.create.validation.fileFormat", {
                  formats: extensions.join("、"),
                }),
              ),
            );
      },
    },
  ],
};

/** 阻止 Upload 自动上传，统一由提交流程直传。 */
function handleBeforeUpload(): boolean {
  return false;
}

/** 移除已选文件。 */
function handleRemoveFile(): void {
  formModel.files = [];
  formRef.value?.clearValidate("files");
}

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

/** 返回数据集列表页。 */
function handleBack(): void {
  void router.push({ name: "dataset-management" });
}

/** 校验并依次创建导入、直传源文件、启动异步导入。 */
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
    const response = await createDatasetImportApi(
      buildDatasetImportInput(
        {
          ...formModel,
          dataType: formModel.dataType,
          dataFormat: formModel.dataFormat,
        },
        file,
      ),
    );
    if (response.code !== "0") throw new Error(response.message);
    if (!response.data?.uploadTarget || response.data.importId == null)
      throw new Error(t("datasetManagement.create.feedback.error"));
    await uploadDatasetSource(response.data.uploadTarget, file);
    const startResponse = await startDatasetImportApi(response.data.importId);
    if (startResponse.code !== "0") throw new Error(startResponse.message);
    message.success(t("datasetManagement.create.feedback.success"));
    handleBack();
  } catch (error: unknown) {
    if (!(error && typeof error === "object" && "errorFields" in error))
      message.error(t("datasetManagement.create.feedback.error"));
  } finally {
    submitting.value = false;
  }
}

// 类型变化时自动选中默认导入格式，并重新校验已选文件的格式兼容性。
watch(
  () => formModel.dataType,
  () => {
    formModel.dataFormat = getDefaultDatasetFormat(formatOptions.value);
    if (formModel.files.length > 0) {
      void formRef.value?.validateFields(["files"]).catch(() => undefined);
    }
  },
);

onMounted(() => {
  // 二级页面自行定制主布局面包屑：数据集管理 > 新建数据集。
  setLayoutPath?.(() => [
    {
      path: "/dataset-management",
      title: t("navigation.menus.datasetManagement"),
    },
    { path: route.fullPath, title: t("navigation.pages.datasetCreate") },
  ]);
  void loadDatasetTypes();
});
</script>

<template>
  <main class="dataset-create-page">
    <a-tabs
      class="dcp-mode-tabs"
      :active-key="designImport ? 'design' : 'legacy'"
      @change="designImport = !designImport"
    >
      <a-tab-pane key="design" :tab="t('semanticSearch.newImport')" />
      <a-tab-pane key="legacy" :tab="t('semanticSearch.legacy')" />
    </a-tabs>
    <SemanticImportForm v-if="designImport" />
    <DmAppFormPageShell v-else>
      <a-form
        ref="formRef"
        class="app-form-page-form"
        :model="formModel"
        :rules="rules"
        layout="vertical"
      >
        <a-form-item
          name="name"
          :label="t('datasetManagement.create.fields.name')"
          required
        >
          <a-input
            v-model:value="formModel.name"
            :maxlength="255"
            :placeholder="t('datasetManagement.create.placeholders.name')"
          />
        </a-form-item>
        <a-form-item
          name="dataType"
          :label="t('datasetManagement.create.fields.type')"
          required
        >
          <a-select
            v-model:value="formModel.dataType"
            :loading="loadingOptions"
            :options="typeOptions"
            :placeholder="t('datasetManagement.create.placeholders.type')"
          />
        </a-form-item>
        <a-form-item name="files" required>
          <template #label>
            <span class="dcp-upload-label">{{
              t("datasetManagement.create.fields.file")
            }}</span>
          </template>
          <a-upload-dragger
            v-model:file-list="formModel.files"
            :accept="uploadAccept"
            :before-upload="handleBeforeUpload"
            :max-count="1"
            :show-upload-list="false"
          >
            <div
              class="dcp-upload-box"
              :class="{ 'dcp-upload-box--has-file': !!uploadFile }"
            >
              <UploadOutlined class="dcp-upload-box-icon" />
              <span class="dcp-upload-box-name">{{
                uploadFileName || t("datasetManagement.create.upload.select")
              }}</span>
              <a-button
                v-if="uploadFile"
                type="text"
                size="small"
                class="dcp-upload-remove"
                :aria-label="t('common.reset')"
                @click.stop="handleRemoveFile"
              >
                <CloseOutlined />
              </a-button>
            </div>
          </a-upload-dragger>
          <div class="dcp-upload-hint font-xs">
            <div>
              {{ t("datasetManagement.create.upload.supportedFormatsHint") }}
            </div>
            <div>{{ t("datasetManagement.create.upload.maxSizeHint") }}</div>
          </div>
        </a-form-item>
        <a-form-item
          name="description"
          :label="t('datasetManagement.create.fields.description')"
        >
          <a-textarea
            v-model:value="formModel.description"
            class="app-description-textarea"
            :rows="1"
            :maxlength="2000"
            :placeholder="
              t('datasetManagement.create.placeholders.description')
            "
          />
        </a-form-item>
      </a-form>
      <template #actions>
        <a-button type="primary" :loading="submitting" @click="handleSubmit">{{
          t("common.confirmAction")
        }}</a-button>
        <a-button :disabled="submitting" @click="handleBack">{{
          t("datasetManagement.create.actions.cancel")
        }}</a-button>
      </template>
    </DmAppFormPageShell>
  </main>
</template>

<style scoped>
.dataset-create-page {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.dcp-mode-tabs {
  flex-shrink: 0;
}
.dataset-create-page > :deep(.app-form-page) {
  flex: 1;
  min-height: 0;
}

/* 拖拽区与表单控件等宽，窄屏随容器收缩，文件仍由提交流程统一上传。 */
.dataset-create-page :deep(.ant-upload-wrapper) {
  display: block;
  width: 400px;
  max-width: 100%;
}

.dataset-create-page :deep(.ant-upload-drag) {
  border-color: var(--dm-border);
  border-radius: 6px;
  background: var(--dm-fill-4);
}

.dataset-create-page :deep(.ant-upload-drag:hover) {
  border-color: var(--dm-primary);
}

.dataset-create-page :deep(.ant-upload-drag .ant-upload-btn) {
  padding: 0;
}

/* 图标和提示上下居中排列；已选文件沿用相同布局，移除入口固定在右上角。 */
.dcp-upload-box {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 118px;
  padding: 16px 32px;
  color: var(--dm-text-2);
}

.dcp-upload-box--has-file {
  color: var(--dm-text);
}

.dcp-upload-box-icon {
  display: inline-flex;
  width: 36px;
  height: 36px;
}

.dcp-upload-box-icon :deep(svg) {
  width: 100%;
  height: 100%;
}

.dcp-upload-box-name {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dcp-upload-remove {
  position: absolute;
  top: 8px;
  right: 8px;
}

.dcp-upload-hint {
  margin-top: 8px;
  color: var(--dm-text-3);
}
</style>
