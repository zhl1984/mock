<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import { DownOutlined } from "@ant-design/icons-vue";
import { message, type FormInstance, type UploadFile } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import { useI18n } from "vue-i18n";
import { onBeforeRouteLeave } from "vue-router";
import {
  getDatasetTypesApi,
  getDatasetPromptTemplatesApi,
  type DatasetImportMethod,
  type DatasetTypeOption,
} from "@/api/dataset";
import { useScenarioStore } from "@/stores/scenario";
import DatasetBrowserUpload from "./DatasetBrowserUpload.vue";
import { useDatasetImport } from "./useDatasetImport";
import DatasetObjectStorageField from "./DatasetObjectStorageField.vue";
import {
  getAllowedDatasetFileExtensions,
  getDatasetTypeOptions,
  getDefaultDatasetFormat,
  isDatasetFileExtensionAllowed,
  isDatasetFileSizeAllowed,
  normalizeDatasetObjectPath,
  validateDatasetName,
  type CreateDatasetFormValues,
  type DatasetImportValues,
  type DatasetNameValidationError,
} from "./create-dataset";

defineOptions({ name: "CreateDataset" });
type CreateDatasetModel = Omit<
  CreateDatasetFormValues,
  "autoGenerateVectors" | "autoMultimodalLabeling" | "sceneIds" | "typeConfig"
> & {
  files: UploadFile[];
  importMethod: DatasetImportMethod;
  relativePath: string;
  frameInterval: number | null;
  autoGenerateVectors: boolean;
  autoMultimodalLabeling: boolean;
};
const emit = defineEmits<{ cancel: []; created: [] }>();
const { t } = useI18n();
const scenarioStore = useScenarioStore();
const formRef = ref<FormInstance>();
const submitting = ref(false);
const loadingOptions = ref(false);
const scenarioLoadFailed = ref(false);
const {
  uploadBytes,
  uploadPercent,
  uploadStatus,
  resetImport,
  submitBrowserImport,
  submitObjectImport,
} = useDatasetImport();
const datasetTypes = ref<DatasetTypeOption[]>([]);
const promptTemplateOptions = ref<{ label: string; value: number }[]>([]);
const formModel = reactive<CreateDatasetModel>({
  description: "",
  files: [],
  importMethod: "BROWSER_UPLOAD",
  relativePath: "",
  frameInterval: 1,
  autoGenerateVectors: false,
  autoMultimodalLabeling: false,
  promptTemplateId: undefined,
  name: "",
  dataType: undefined,
  dataFormat: undefined,
});
const typeOptions = computed(() =>
  getDatasetTypeOptions(datasetTypes.value, (key) => t(key)),
);
const selectedTypeKey = computed(
  () =>
    typeOptions.value.find(({ value }) => value === formModel.dataType)?.key,
);
const isImage2D = computed(() => selectedTypeKey.value === "image2D");
const showFrameInterval = computed(() => selectedTypeKey.value === "video");
const showDatasetSwitches = computed(
  () =>
    selectedTypeKey.value === "autonomousDriving" ||
    isImage2D.value ||
    showFrameInterval.value,
);
const showPromptTemplate = computed(
  () => showDatasetSwitches.value && formModel.autoMultimodalLabeling,
);
const defaultSceneByType = {
  medicalImaging: "datasetManagement.create.types.medicalImaging",
  autonomousDriving: "datasetManagement.create.types.autonomousDriving",
  image2D: undefined,
  video: "datasetManagement.create.scenes.embodiedIntelligence",
} as const;
const registeredFormats = computed(
  () =>
    datasetTypes.value.find(({ code }) => code === formModel.dataType)
      ?.formats ?? [],
);
const singleFormatLabels = {
  medicalImaging: "DICOM",
  video: "MP4",
};
const formatOptions = computed(() => {
  const formats = registeredFormats.value;
  // 这两种类型的唯一格式按设计稿展示，保留接口返回的编码用于提交。
  const type = selectedTypeKey.value;
  const fixedLabel =
    formats.length === 1 && (type === "medicalImaging" || type === "video")
      ? singleFormatLabels[type]
      : undefined;
  return formats.map(({ code, name }) => ({
    label: fixedLabel ?? name,
    value: code,
  }));
});
const formatDisabled = computed(
  () =>
    formatOptions.value.length === 0 ||
    (!isImage2D.value && formatOptions.value.length === 1),
);
const selectedFormat = computed(() =>
  registeredFormats.value.find(({ code }) => code === formModel.dataFormat),
);
const scenarioOptions = computed(() =>
  scenarioStore.scenarios.map(({ id, sceneName }) => ({
    label: sceneName,
    value: id,
  })),
);
const editedScenesByType = reactive(new Map<string, number[]>());
const selectedSceneIds = computed({
  // 分类型保留手动选择（包括清空），同时兼容场景列表晚于类型加载。
  get() {
    const type = selectedTypeKey.value;
    const edited = editedScenesByType.get(type ?? "");
    if (edited) return edited;
    const sceneKey = type && defaultSceneByType[type];
    const match = sceneKey
      ? scenarioOptions.value.find(({ label }) => label === t(sceneKey))
      : undefined;
    return match ? [match.value] : [];
  },
  set(ids: number[]) {
    editedScenesByType.set(selectedTypeKey.value ?? "", ids);
  },
});
const importMethodOptions = computed(() => [
  {
    label: t("datasetManagement.create.importMethods.browser"),
    value: "BROWSER_UPLOAD",
  },
  {
    label: t("datasetManagement.create.importMethods.objectStorage"),
    value: "OBJECT_STORAGE",
  },
]);
const browserUpload = computed(
  () => formModel.importMethod === "BROWSER_UPLOAD",
);
const allowedFileExtensions = computed(() =>
  getAllowedDatasetFileExtensions(selectedFormat.value?.fileExtensions ?? []),
);
const objectPath = computed(() => {
  const path = normalizeDatasetObjectPath(formModel.relativePath);
  return path &&
    allowedFileExtensions.value.length &&
    isDatasetFileExtensionAllowed(path, allowedFileExtensions.value)
    ? path
    : undefined;
});
const objectCheckInput = computed(() => {
  const { dataType, dataFormat } = formModel;
  const relativePath = objectPath.value;
  return dataType && dataFormat && relativePath
    ? { dataType, dataFormat, relativePath }
    : undefined;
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
  dataFormat: [
    {
      required: true,
      message: t("datasetManagement.create.validation.format"),
      trigger: "change",
    },
  ],
  relativePath: [
    {
      trigger: "blur",
      validator: () => {
        // 空路径与不合规的路径分别提示，检查按钮与提交校验使用同一规范。
        if (objectPath.value) return Promise.resolve();
        const key = formModel.relativePath.trim()
          ? "objectPathInvalid"
          : "objectPathRequired";
        return Promise.reject(
          new Error(t(`datasetManagement.create.validation.${key}`)),
        );
      },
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
        // 空值由必选规则统一提示，避免同一字段渲染两条相同错误。
        if (!uploadFile || !fileName) {
          return Promise.resolve();
        }
        if (
          !allowedFileExtensions.value.length ||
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
  frameInterval: [
    {
      type: "number",
      min: 0.01,
      required: true,
      message: t("datasetManagement.create.validation.frameInterval"),
      trigger: "change",
    },
  ],
};

/** 加载后端允许的数据类型及对应导入格式。 */
async function loadDatasetTypes(): Promise<void> {
  loadingOptions.value = true;
  try {
    const response = await getDatasetTypesApi();
    if (String(response.code) !== "0" || !Array.isArray(response.data))
      throw new Error(response.message ?? undefined);
    datasetTypes.value = response.data;
  } catch {
    message.error(t("datasetManagement.create.feedback.optionsError"));
  } finally {
    loadingOptions.value = false;
  }
}
/** 加载当前可选的提示词模板。 */
async function loadPromptTemplates(): Promise<void> {
  try {
    const templates = await getDatasetPromptTemplatesApi();
    promptTemplateOptions.value = templates.map(({ id, name }) => ({
      label: name,
      value: id,
    }));
  } catch {
    message.error(t("datasetManagement.create.feedback.promptTemplatesError"));
  }
}
/** 重置创建页内所有临时状态。 */
function resetForm(): void {
  Object.assign(formModel, {
    description: "",
    files: [],
    importMethod: "BROWSER_UPLOAD",
    relativePath: "",
    frameInterval: 1,
    autoGenerateVectors: false,
    autoMultimodalLabeling: false,
    promptTemplateId: undefined,
    name: "",
    dataType: undefined,
    dataFormat: undefined,
  });
  editedScenesByType.clear();
  resetImport();
  formRef.value?.clearValidate();
}
/** 非提交期间清理表单并通知页面返回列表。 */
function handleCancel(): void {
  if (!submitting.value) {
    resetForm();
    emit("cancel");
  }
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

/** 校验当前来源并提交相应流程；隐藏来源不参与创建。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  submitting.value = true;
  const isBrowserUpload = browserUpload.value;
  try {
    await formRef.value?.validate();
    if (!formModel.dataType || !formModel.dataFormat) return;
    const values: DatasetImportValues = {
      name: formModel.name,
      description: formModel.description,
      sceneIds: selectedSceneIds.value,
      dataType: formModel.dataType,
      dataFormat: formModel.dataFormat,
      autoGenerateVectors:
        showDatasetSwitches.value && formModel.autoGenerateVectors,
      autoMultimodalLabeling:
        showDatasetSwitches.value && formModel.autoMultimodalLabeling,
      ...(showPromptTemplate.value && formModel.promptTemplateId != null
        ? { promptTemplateId: formModel.promptTemplateId }
        : {}),
      // 类型配置只对视频有效，避免其他数据类型收到不适用配置。
      ...(showFrameInterval.value && formModel.frameInterval != null
        ? {
            typeConfig: {
              frameIntervalSeconds: formModel.frameInterval,
            },
          }
        : {}),
    };
    if (isBrowserUpload) {
      // 浏览器来源必须存在本地文件，表单字段会先给出缺失提示。
      const file = formModel.files[0]?.originFileObj;
      if (!file) return;
      await submitBrowserImport(values, file);
    } else {
      // 对象来源只发送通过表单校验的规范化路径。
      const path = objectPath.value;
      if (!path) return;
      await submitObjectImport(values, path);
    }
    message.success(
      t(
        isBrowserUpload
          ? "datasetManagement.create.feedback.success"
          : "datasetManagement.create.feedback.objectImportSuccess",
      ),
    );
    resetForm();
    emit("created");
  } catch (error: unknown) {
    // 字段错误已由表单展示，接口错误保留输入供用户重试。
    if (!(error && typeof error === "object" && "errorFields" in error)) {
      if (isBrowserUpload) uploadStatus.value = "error";
      message.error(getSubmitErrorMessage(error));
    }
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  window.addEventListener("beforeunload", handleBeforeUnload);
  void loadDatasetTypes();
  void loadPromptTemplates();
  void scenarioStore.initialize().catch(() => {
    // 场景请求已统一处理接口反馈，空状态提示失败但不阻断创建。
    scenarioLoadFailed.value = true;
  });
});
onBeforeUnmount(() =>
  window.removeEventListener("beforeunload", handleBeforeUnload),
);

// 创建任务尚未交给全局上传管理器时禁止路由离开，避免丢失本地文件和 Hash 状态。
onBeforeRouteLeave(() => !submitting.value);

watch(
  () => formModel.dataType,
  () => {
    // 2D 保留选择提示，由用户确认接口提供的格式。
    formModel.dataFormat = isImage2D.value
      ? undefined
      : getDefaultDatasetFormat(formatOptions.value);
    formRef.value?.clearValidate(["dataFormat"]);
  },
);

watch(
  () => formModel.dataFormat,
  () => {
    // 手动选择或改变类型时按新格式重新校验浏览器源文件。
    if (browserUpload.value && formModel.files.length > 0) {
      void formRef.value?.validateFields(["files"]).catch(() => undefined);
    }
    formRef.value?.clearValidate(["relativePath"]);
  },
);
</script>

<template>
  <section class="create-dataset-panel secondary-form-page">
    <div class="cdp-body secondary-form-body">
      <a-form
        ref="formRef"
        class="cdp-form"
        :label-col="{ span: 24 }"
        :model="formModel"
        :rules="rules"
        :disabled="submitting"
        :wrapper-col="{ span: 24 }"
        layout="vertical"
        size="middle"
      >
        <a-form-item
          class="secondary-form-field"
          :label="t('datasetManagement.create.fields.name')"
          name="name"
          required
          ><a-input
            v-model:value="formModel.name"
            :maxlength="50"
            :placeholder="t('datasetManagement.create.placeholders.name')"
            size="middle"
        /></a-form-item>
        <a-form-item
          class="secondary-form-field"
          :label="t('datasetManagement.create.fields.type')"
          name="dataType"
          ><a-select
            v-model:value="formModel.dataType"
            :loading="loadingOptions"
            :options="typeOptions"
            :placeholder="t('datasetManagement.create.placeholders.type')"
            size="middle"
        /></a-form-item>
        <a-form-item
          class="secondary-form-field"
          :label="t('datasetManagement.create.fields.format')"
          name="dataFormat"
        >
          <a-select
            v-model:value="formModel.dataFormat"
            :disabled="formatDisabled"
            :options="formatOptions"
            :placeholder="t('datasetManagement.create.placeholders.format')"
            size="middle"
          />
        </a-form-item>
        <a-form-item
          class="secondary-form-field"
          :label="t('datasetManagement.create.fields.scenes')"
          html-for="dataset-sceneIds"
        >
          <a-select
            id="dataset-sceneIds"
            v-model:value="selectedSceneIds"
            :loading="scenarioStore.status === 'loading'"
            :not-found-content="
              scenarioLoadFailed
                ? t('datasetManagement.create.feedback.scenesError')
                : undefined
            "
            :options="scenarioOptions"
            :placeholder="t('datasetManagement.create.placeholders.scenes')"
            mode="multiple"
            option-filter-prop="label"
            show-arrow
            size="middle"
            allow-clear
          >
            <template v-if="scenarioStore.status !== 'loading'" #suffixIcon>
              <DownOutlined class="ant-select-suffix" />
            </template>
          </a-select>
        </a-form-item>
        <a-form-item
          class="secondary-form-field"
          :label="t('datasetManagement.create.fields.importMethod')"
          name="importMethod"
          required
        >
          <a-radio-group
            v-model:value="formModel.importMethod"
            :options="importMethodOptions"
            option-type="button"
            size="default"
          />
        </a-form-item>
        <DatasetBrowserUpload
          v-if="browserUpload"
          v-model:files="formModel.files"
          :extensions="allowedFileExtensions"
          :status="uploadStatus"
          :bytes="uploadBytes"
          :percent="uploadPercent"
        />
        <a-form-item
          v-else
          class="cdp-object-field"
          :label="t('datasetManagement.create.fields.objectPath')"
          name="relativePath"
        >
          <DatasetObjectStorageField
            v-model:value="formModel.relativePath"
            :input="objectCheckInput"
            :disabled="submitting"
          />
        </a-form-item>
        <a-form-item
          v-if="showFrameInterval"
          class="cdp-frame-field"
          :label="t('datasetManagement.create.fields.frameInterval')"
          name="frameInterval"
        >
          <a-input-number
            v-model:value="formModel.frameInterval"
            class="cdp-frame-input"
            :controls="false"
            :min="0.01"
            :precision="2"
            aria-describedby="dataset-frame-interval-hint"
            size="middle"
          />
          <div id="dataset-frame-interval-hint" class="cdp-frame-hint">
            {{ t("datasetManagement.create.frameIntervalHint") }}
          </div>
        </a-form-item>
        <div
          v-if="showDatasetSwitches"
          class="cdp-vector-setting secondary-form-field flex-between"
        >
          <label id="dataset-vector-setting-label">
            {{ t("datasetManagement.create.fields.autoGenerateVectors") }}
          </label>
          <a-switch
            v-model:checked="formModel.autoGenerateVectors"
            :disabled="submitting"
            aria-labelledby="dataset-vector-setting-label"
          />
        </div>
        <div
          v-if="showDatasetSwitches"
          class="cdp-vector-setting secondary-form-field flex-between"
          :class="{ 'cdp-vector-setting--with-template': showPromptTemplate }"
        >
          <label id="dataset-multimodal-setting-label">
            {{ t("datasetManagement.create.fields.multimodalAnnotation") }}
          </label>
          <a-switch
            v-model:checked="formModel.autoMultimodalLabeling"
            :disabled="submitting"
            aria-labelledby="dataset-multimodal-setting-label"
          />
        </div>
        <a-form-item
          v-if="showPromptTemplate"
          class="secondary-form-field"
          name="promptTemplateId"
        >
          <a-select
            v-model:value="formModel.promptTemplateId"
            :options="promptTemplateOptions"
            :placeholder="
              t('datasetManagement.create.placeholders.promptTemplate')
            "
            :aria-label="
              t('datasetManagement.create.placeholders.promptTemplate')
            "
            option-filter-prop="label"
            size="middle"
            show-search
            allow-clear
          />
        </a-form-item>
        <a-form-item
          class="cdp-description secondary-form-field"
          :label="t('datasetManagement.create.fields.description')"
          name="description"
          ><a-textarea
            v-model:value="formModel.description"
            :maxlength="2000"
            :placeholder="
              t('datasetManagement.create.placeholders.description')
            "
            :rows="1"
            size="middle"
        /></a-form-item>
      </a-form>
    </div>
    <footer class="cdp-footer secondary-form-footer">
      <a-button
        type="primary"
        size="large"
        :loading="submitting"
        @click="handleSubmit"
      >
        {{ t("datasetManagement.create.actions.submit") }}
      </a-button>
      <a-button size="large" :disabled="submitting" @click="handleCancel">
        {{ t("datasetManagement.create.actions.cancel") }}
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

.create-dataset-panel .cdp-body {
  box-sizing: border-box;
  width: 100%;
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

/* 与设计稿的表单节奏对齐，控制字段间距及标签到控件的距离。 */
.cdp-form :deep(.ant-form-item) {
  margin-bottom: 20px;
}

.cdp-form :deep(.ant-form-item-label) {
  padding-bottom: 5px;
}

.cdp-frame-input {
  width: 90px;
}

.cdp-frame-hint {
  color: var(--dm-text-3);
}

.cdp-vector-setting {
  min-height: 22px;
  align-items: center;
  margin-bottom: 25px;
  padding-top: 5px;
  color: var(--dm-text-1);
  font-weight: 600;
}

.cdp-vector-setting--with-template {
  margin-bottom: 8px;
}

.cdp-frame-field + .cdp-vector-setting {
  padding-top: 7px;
}

/* 与添加角色页同样从单行高度开始，保留浏览器的纵向拖拽手柄。 */
.cdp-description :deep(textarea.ant-input.ant-input) {
  height: 32px;
  min-height: 32px;
  resize: vertical;
}

/* 文件地址与检查按钮在宽屏共用一行，窄屏随正文收缩。 */
.cdp-body .cdp-object-field {
  width: min(100%, 840px);
}

.cdp-body :deep(.ant-form-item:last-child) {
  margin-bottom: 0;
}

.create-dataset-panel .cdp-footer {
  display: flex;
  flex: 0 0 auto;
  justify-content: flex-start;
  gap: 8px;
  padding: 16px 20px;
}
</style>
