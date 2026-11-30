<template>
  <DmAppFormPageShell>
    <a-form
      class="app-form-page-form"
      layout="vertical"
      :model="form"
      :disabled="saving"
      @finish="handleSubmit"
    >
      <a-form-item :label="t('platformDatasets.owner')">
        <a-input :value="t('platformDatasets.platform')" disabled />
      </a-form-item>
      <a-form-item
        name="name"
        :label="t('platformDatasets.name')"
        :rules="nameRules"
      >
        <a-input v-model:value="form.name" :maxlength="100" />
      </a-form-item>
      <a-form-item
        name="format"
        :label="t('platformDatasets.format')"
        :rules="formatRules"
      >
        <a-select v-model:value="form.format" :options="formatOptions" />
      </a-form-item>
      <a-form-item
        name="description"
        :label="t('platformDatasets.description')"
      >
        <a-textarea v-model:value="form.description" :maxlength="1000" />
      </a-form-item>
      <a-form-item
        :label="t('platformDatasets.file')"
        required
        :help="fileHelp"
        :validate-status="fileStatus"
      >
        <a-upload
          v-model:file-list="uploadList"
          :before-upload="keepLocal"
          :max-count="1000"
          multiple
        >
          <a-button
            ><UploadOutlined />{{ t("platformDatasets.upload") }}</a-button
          >
        </a-upload>
      </a-form-item>
      <a-alert v-if="error" type="error" :message="error" show-icon />
      <button ref="submitButton" type="submit" hidden />
    </a-form>
    <template #actions>
      <a-button
        type="primary"
        :loading="saving"
        @click="submitButton?.click()"
        >{{ t("platformDatasets.confirmImport") }}</a-button
      >
      <a-button :disabled="saving" @click="handleBack">{{
        t("platformDatasets.cancel")
      }}</a-button>
    </template>
  </DmAppFormPageShell>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { UploadOutlined } from "@ant-design/icons-vue";
import { message, type UploadFile } from "ant-design-vue";
import { importPlatformDataset } from "@/api/platform-datasets";
import {
  importFormats,
  type ImportFormat,
} from "@/api/platform-datasets/prepare-import";

import { useCatalogBreadcrumb } from "../useCatalogBreadcrumb";

useCatalogBreadcrumb("platformDatasets.importTitle");
const { t } = useI18n();
const router = useRouter();
const saving = ref(false);
const error = ref("");
const submitted = ref(false);
const submitButton = ref<HTMLButtonElement>();
const uploadList = ref<UploadFile[]>([]);
const form = reactive<{
  name: string;
  format?: ImportFormat;
  description: string;
}>({ name: "", description: "" });
const nameRules = computed(() => [
  {
    required: true,
    whitespace: true,
    message: t("platformDatasets.nameRequired"),
  },
]);
const formatRules = computed(() => [
  { required: true, message: t("platformDatasets.formatRequired") },
]);
const formatOptions = computed(() =>
  importFormats.map((value) => ({
    value,
    label: t(`platformDatasets.formats.${value}`),
  })),
);
const fileStatus = computed(() =>
  submitted.value && !uploadList.value.length ? "error" : undefined,
);
const fileHelp = computed(() =>
  fileStatus.value ? t("platformDatasets.noFile") : undefined,
);

/** 文件先留在浏览器，提交时统一检查及入库。 */
function keepLocal(): false {
  return false;
}

/** 离开未提交表单回到运维目录。 */
function handleBack(): void {
  void router.push({ name: "platform-datasets" });
}

/** 使用已验证表单及真实文件解析后创建数据集。 */
async function handleSubmit(): Promise<void> {
  if (saving.value || !form.format) return;
  submitted.value = true;
  error.value = "";
  const files: File[] = uploadList.value.flatMap<File>((item) =>
    item.originFileObj
      ? [item.originFileObj]
      : item instanceof File
        ? [item]
        : [],
  );
  if (!files.length) return;
  saving.value = true;
  try {
    const dataset = await importPlatformDataset({
      name: form.name.trim(),
      description: form.description.trim(),
      format: form.format,
      files,
    });
    void message.success(t("platformDatasets.importSucceeded"));
    await router.push({
      name: "platform-datasets-detail",
      params: { id: dataset.id },
    });
  } catch (err) {
    error.value =
      err instanceof Error ? err.message : t("platformDatasets.importFailed");
  } finally {
    saving.value = false;
  }
}
</script>
