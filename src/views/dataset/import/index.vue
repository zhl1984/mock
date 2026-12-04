<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref } from "vue";
import { UploadOutlined } from "@ant-design/icons-vue";
import { message, type FormInstance, type UploadFile } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import {
  createDatasetCatalogMock,
  DATASET_CATALOG_PLATFORM_OWNER,
  type DatasetCatalogFormat,
} from "@/api/dataset-catalog";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";

interface ImportForm {
  name: string;
  format: DatasetCatalogFormat | undefined;
  description: string;
  files: UploadFile[];
}

const { t } = useI18n();
const router = useRouter();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
const formRef = ref<FormInstance>();
const submitting = ref(false);
const form = reactive<ImportForm>({
  name: "",
  format: undefined,
  description: "",
  files: [],
});
const formats: DatasetCatalogFormat[] = [
  "text",
  "image",
  "coco",
  "pascalVoc",
  "yolo",
  "dicom",
  "audio",
  "video",
];
const formatOptions = computed(() =>
  formats.map((value) => ({
    value,
    label: t(`datasetCatalog.importForm.formats.${value}`),
  })),
);

/** 阻止 Upload 自动发送文件，仅在本地保留选中文件。 */
function handleBeforeUpload(): boolean {
  return false;
}

/** 取消时返回数据集目录，不创建模拟记录。 */
function handleCancel(): void {
  if (!submitting.value) void router.push({ name: "dataset" });
}

/** 校验必填字段后写入当前会话的模拟目录，不上传文件。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value || !formRef.value) return;
  submitting.value = true;
  try {
    await formRef.value.validate();
    const file = form.files[0];
    // 仅在校验通过且文件和格式均存在时创建模拟记录。
    if (!file || !form.format) return;
    createDatasetCatalogMock({
      name: form.name,
      format: form.format,
      description: form.description,
      sourceFileName: file.name,
    });
    message.success(t("datasetCatalog.importForm.mockSuccess"));
    await router.push({ name: "dataset" });
  } catch (error: unknown) {
    // 表单校验失败由字段内的错误信息展示。
    if (typeof error === "object" && error !== null && "errorFields" in error)
      return;
    message.error(t("datasetManagement.error.description"));
  } finally {
    submitting.value = false;
  }
}

/** 直达和从目录进入时使用同一组面包屑。 */
onMounted(() => {
  setLayoutPath?.(() => [
    { path: "/dataset", title: t("datasetCatalog.title") },
    { path: "/dataset/import", title: t("datasetCatalog.import") },
  ]);
});
</script>

<template>
  <div class="dataset-import-page secondary-form-page">
    <main class="di-scroll">
      <div class="di-body secondary-form-body">
        <a-form ref="formRef" :model="form" layout="vertical" size="middle">
          <a-form-item
            :label="t('datasetCatalog.importForm.owner')"
            class="secondary-form-field"
          >
            <a-input :value="DATASET_CATALOG_PLATFORM_OWNER" disabled />
          </a-form-item>
          <a-form-item
            :label="t('datasetCatalog.importForm.name')"
            name="name"
            :rules="[
              {
                required: true,
                whitespace: true,
                message: t('datasetCatalog.importForm.requiredName'),
              },
            ]"
            class="secondary-form-field"
          >
            <a-input v-model:value="form.name" />
          </a-form-item>
          <a-form-item
            :label="t('datasetCatalog.importForm.format')"
            name="format"
            :rules="[
              {
                required: true,
                message: t('datasetCatalog.importForm.requiredFormat'),
              },
            ]"
            class="secondary-form-field"
          >
            <a-select v-model:value="form.format" :options="formatOptions" />
          </a-form-item>
          <a-form-item
            :label="t('datasetCatalog.importForm.description')"
            class="secondary-form-field"
          >
            <a-textarea
              v-model:value="form.description"
              :auto-size="{ minRows: 1, maxRows: 3 }"
            />
          </a-form-item>
          <a-form-item
            :label="t('datasetCatalog.importForm.file')"
            name="files"
            :rules="[
              {
                required: true,
                type: 'array',
                min: 1,
                message: t('datasetCatalog.importForm.requiredFile'),
              },
            ]"
            class="secondary-form-field"
          >
            <a-upload
              v-model:file-list="form.files"
              :before-upload="handleBeforeUpload"
              :max-count="1"
            >
              <a-button
                ><template #icon><UploadOutlined /></template
                >{{ t("datasetCatalog.importForm.chooseFile") }}</a-button
              >
            </a-upload>
          </a-form-item>
        </a-form>
      </div>
    </main>
    <footer class="di-footer secondary-form-footer">
      <a-button
        type="primary"
        size="large"
        :loading="submitting"
        @click="handleSubmit"
      >
        {{ t("datasetCatalog.importForm.submit") }}
      </a-button>
      <a-button size="large" :disabled="submitting" @click="handleCancel">{{
        t("common.cancel")
      }}</a-button>
    </footer>
  </div>
</template>

<style scoped lang="less">
.dataset-import-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
}
.di-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.di-body {
  padding-top: 20px;
  padding-bottom: 20px;
}
.di-footer {
  display: flex;
  flex: 0 0 auto;
  gap: 8px;
  padding-top: 16px;
  padding-bottom: 16px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
</style>
