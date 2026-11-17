<script setup lang="ts">
import { inject, onMounted } from "vue";
import { useRoute } from "vue-router";
import {
  UploadOutlined,
  CloseOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { useUnifiedImport } from "./useUnifiedImport";

const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const {
  t,
  tr,
  formRef,
  form,
  rules,
  loading,
  loadFailed,
  load,
  submitting,
  scanning,
  progress,
  file,
  fileError,
  typeOptions,
  formatOptions,
  sceneOptions,
  isVideo,
  vectorAvailable,
  bucket,
  root,
  merchantName,
  storageAvailable,
  scan,
  scanCategories,
  handleBeforeUpload,
  handleRemoveFile,
  handleScan,
  handleSubmit,
  handleBack,
} = useUnifiedImport();
/** 完整设置二级面包屑，不依赖主布局已有的当前路由标题。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/dataset-management",
      title: t("navigation.menus.datasetManagement"),
    },
    { path: route.fullPath, title: t("navigation.pages.datasetCreate") },
  ]);
});
</script>

<template>
  <main class="dataset-create-page">
    <a-result v-if="loadFailed" status="error" :title="tr('loadFailed')">
      <template #extra
        ><a-button @click="load">{{
          t("semanticSearch.retry")
        }}</a-button></template
      >
    </a-result>
    <DmAppFormPageShell v-else>
      <a-spin :spinning="loading">
        <a-form
          ref="formRef"
          class="app-form-page-form"
          layout="vertical"
          :model="form"
          :rules="rules"
          :disabled="submitting || loading"
        >
          <a-form-item
            name="name"
            :label="t('datasetManagement.create.fields.name')"
            required
          >
            <a-input
              v-model:value="form.name"
              :maxlength="255"
              :placeholder="t('datasetManagement.create.placeholders.name')"
            />
          </a-form-item>
          <a-form-item name="dataType" :label="tr('dataType')" required>
            <a-select
              v-model:value="form.dataType"
              :options="typeOptions"
              :placeholder="tr('typePlaceholder')"
            />
          </a-form-item>
          <a-form-item name="format" :label="tr('dataFormat')" required>
            <a-select
              v-model:value="form.format"
              :options="formatOptions"
              :disabled="
                !form.dataType || formatOptions.length === 1 || submitting
              "
              :placeholder="tr('formatPlaceholder')"
            />
          </a-form-item>
          <a-form-item :label="t('semanticSearch.scenes')">
            <a-select
              v-model:value="form.sceneIds"
              mode="multiple"
              max-tag-count="responsive"
              :options="sceneOptions"
              :placeholder="t('semanticSearch.selectScene')"
            />
          </a-form-item>
          <a-form-item :label="t('semanticSearch.importSource')" required>
            <a-radio-group v-model:value="form.source">
              <a-radio-button value="browser">{{
                t("semanticSearch.browserSource")
              }}</a-radio-button>
              <a-radio-button value="storage">{{
                t("semanticSearch.storageSource")
              }}</a-radio-button>
            </a-radio-group>
          </a-form-item>
          <a-form-item
            v-if="form.source === 'browser'"
            :label="t('datasetManagement.create.fields.file')"
            required
            :validate-status="fileError ? 'error' : undefined"
            :help="fileError"
          >
            <a-upload-dragger
              accept=".zip,.rar,.7z,.tar.gz"
              :before-upload="handleBeforeUpload"
              :show-upload-list="false"
              :max-count="1"
              :multiple="false"
              :disabled="submitting"
            >
              <div
                class="dcp-upload-box"
                :class="{ 'dcp-upload-box--has-file': !!file }"
              >
                <UploadOutlined class="dcp-upload-box-icon" />
                <span class="dcp-upload-box-name">{{
                  file?.name || t("datasetManagement.create.upload.select")
                }}</span>
                <a-button
                  v-if="file"
                  type="text"
                  size="small"
                  class="dcp-upload-remove"
                  :aria-label="tr('removeFile')"
                  @click.stop="handleRemoveFile"
                  ><CloseOutlined
                /></a-button>
              </div>
            </a-upload-dragger>
            <div class="dcp-upload-hint font-xs">
              <div>
                {{ t("datasetManagement.create.upload.supportedFormatsHint") }}
              </div>
              <div>{{ t("datasetManagement.create.upload.maxSizeHint") }}</div>
            </div>
          </a-form-item>
          <template v-else>
            <a-alert
              v-if="!storageAvailable"
              type="warning"
              show-icon
              class="m-b-20"
              :message="tr('storageUnavailable')"
            />
            <a-form-item :label="tr('storageBucket')"
              ><a-input :value="bucket" disabled :title="merchantName"
            /></a-form-item>
            <a-form-item :label="tr('storageRoot')"
              ><a-input :value="root" disabled
            /></a-form-item>
            <a-form-item name="directory" :label="tr('directory')" required>
              <a-input
                v-model:value="form.directory"
                :placeholder="tr('directoryPlaceholder')"
                :disabled="!storageAvailable || submitting"
              />
            </a-form-item>
            <a-button
              class="m-b-20"
              :loading="scanning"
              :disabled="!form.format || !storageAvailable || submitting"
              @click="handleScan"
              ><SearchOutlined />{{
                scan ? tr("rescan") : tr("scan")
              }}</a-button
            >
            <a-descriptions
              v-if="scan"
              :title="tr('scanTitle')"
              :column="1"
              size="small"
              class="dcp-scan m-b-20"
            >
              <a-descriptions-item :label="tr('scanCount')">{{
                tr("count").replace("{count}", String(scan.count))
              }}</a-descriptions-item>
              <a-descriptions-item :label="tr('scanFailed')">{{
                scan.failed
              }}</a-descriptions-item>
              <a-descriptions-item
                v-if="scanCategories.length"
                :label="tr('scanCategories')"
                ><a-tag v-for="category in scanCategories" :key="category">{{
                  category
                }}</a-tag></a-descriptions-item
              >
              <a-descriptions-item :label="tr('source')"
                ><a-tooltip :title="tr('sourceReferenceTip')">{{
                  tr("sourceReference")
                }}</a-tooltip></a-descriptions-item
              >
            </a-descriptions>
          </template>
          <a-form-item
            v-if="isVideo"
            :label="tr('interval')"
            :extra="tr('intervalTip')"
          >
            <a-input-number
              v-model:value="form.frameInterval"
              :min="0.01"
              :placeholder="tr('intervalPlaceholder')"
            />
          </a-form-item>
          <a-form-item v-if="vectorAvailable">
            <div class="dcp-vector-row flex-between items-center gap-12">
              <a-tooltip :title="tr('vectorTip')"
                ><strong class="font-base">{{
                  t("semanticSearch.autoVector")
                }}</strong></a-tooltip
              >
              <a-switch v-model:checked="form.autoVector" />
            </div>
          </a-form-item>
          <a-form-item
            name="description"
            :label="t('datasetManagement.create.fields.description')"
          >
            <a-textarea
              v-model:value="form.description"
              class="app-description-textarea"
              :rows="1"
              :maxlength="2000"
              :placeholder="
                t('datasetManagement.create.placeholders.description')
              "
            />
          </a-form-item>
          <a-progress
            v-if="submitting && progress > 0"
            :percent="progress"
            status="active"
          />
        </a-form>
      </a-spin>
      <template #actions>
        <a-button
          type="primary"
          :loading="submitting"
          :disabled="loading"
          @click="handleSubmit"
          >{{ t("common.confirmAction") }}</a-button
        >
        <a-button :disabled="submitting" @click="handleBack">{{
          t("common.cancel")
        }}</a-button>
      </template>
    </DmAppFormPageShell>
  </main>
</template>

<style scoped>
.dataset-create-page {
  height: 100%;
}
/* 上传区域沿用原表单的尺寸、边框及主题令牌。 */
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
.dcp-vector-row,
.dcp-scan {
  width: 400px;
  max-width: 100%;
}
</style>
