<script setup lang="ts">
import { computed } from "vue";
import { UploadOutlined } from "@ant-design/icons-vue";
import type { UploadFile } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { formatFileSize } from "@/utils/format";
import type { DatasetBrowserUploadStatus } from "./create-dataset";

const props = defineProps<{
  extensions: string[];
  status: DatasetBrowserUploadStatus;
  bytes: number;
  percent: number;
}>();
const files = defineModel<UploadFile[]>("files", { required: true });
const { t } = useI18n();
const dottedExtensions = computed(() =>
  props.extensions.map((extension) => `.${extension}`),
);
const accept = computed(() => dottedExtensions.value.join(","));
const extensionHint = computed(() =>
  t("datasetManagement.create.upload.archiveHint", {
    formats: dottedExtensions.value.join("、"),
  }),
);
const statusKeys = {
  idle: "datasetManagement.create.upload.hashing",
  hashing: "datasetManagement.create.upload.hashing",
  creating: "datasetManagement.create.upload.creating",
  error: "datasetManagement.create.upload.failed",
} as const;
const progressStatus = computed(() =>
  props.status === "error" ? "exception" : "active",
);

/** 保留本地文件，由提交动作创建 Multipart 会话后上传。 */
function handleBeforeUpload(): boolean {
  return false;
}
</script>

<template>
  <a-form-item
    class="dataset-browser-upload secondary-form-field"
    :label="t('datasetManagement.create.fields.file')"
    name="files"
  >
    <a-upload-dragger
      v-model:file-list="files"
      :accept="accept"
      :before-upload="handleBeforeUpload"
      class="dbu-drop"
      :max-count="1"
    >
      <div class="dbu-select flex-column flex-center gap-8">
        <UploadOutlined class="dbu-icon" />
        <span>{{ t("datasetManagement.create.upload.select") }}</span>
      </div>
    </a-upload-dragger>
    <div class="dbu-hint font-xs m-t-8">
      <div>{{ extensionHint }}</div>
      <div>{{ t("datasetManagement.create.upload.sizeHint") }}</div>
    </div>
    <div v-if="props.status !== 'idle'" class="m-t-12">
      <div class="dbu-hint font-xs flex-between">
        <span>{{ t(statusKeys[props.status]) }}</span>
        <span
          >{{ formatFileSize(props.bytes) }} /
          {{ formatFileSize(files[0]?.originFileObj?.size ?? 0) }}</span
        >
      </div>
      <a-progress
        :percent="props.percent"
        :status="progressStatus"
        size="small"
      />
    </div>
  </a-form-item>
</template>

<style scoped lang="less">
.dbu-hint {
  color: var(--dm-text-3);
}

.dbu-drop :deep(.ant-upload-drag) {
  min-height: 120px;
  border-color: var(--dm-border);
  background: var(--dm-fill-4);
}

.dbu-drop :deep(.ant-upload-btn) {
  padding: 12px 16px;
}

/* 保证拖拽区在没有文件时仍与设计稿的高度一致。 */
.dbu-select {
  min-height: 92px;
  color: var(--dm-text-2);
}

.dbu-icon {
  font-size: 0.36rem;
  line-height: 1;
}
</style>
