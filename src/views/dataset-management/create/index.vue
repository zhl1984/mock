<script setup lang="ts">
import { inject, onMounted } from "vue";
import { useRoute } from "vue-router";
import {
  UploadOutlined,
  CloseOutlined,
  SearchOutlined,
  FolderOutlined,
} from "@ant-design/icons-vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { useUnifiedImport } from "./useUnifiedImport";
import DatasetPromptFields from "../components/DatasetPromptFields.vue";

const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const {
  t,
  tr,
  formRef,
  form,
  annotation,
  processingAvailable,
  storageDesignAvailable,
  rules,
  loading,
  loadFailed,
  load,
  submitting,
  scanning,
  progress,
  importOutcomeUnknown,
  importComplete,
  importStatus,
  importStatusType,
  file,
  fileError,
  typeOptions,
  formatOptions,
  sceneOptions,
  realImageImport,
  isVideo,
  storageAddressPrefix,
  merchantName,
  storageAvailable,
  folders,
  folderCursor,
  foldersLoaded,
  folderError,
  handleMoreFolders,
  handleBeforeUpload,
  handleRemoveFile,
  handleScan,
  handleSubmit,
  handleBack,
} = useUnifiedImport();
/** 同步抽帧间隔输入值，将空值统一转为 null。 */
function handleFrameIntervalChange(value: string | number | null): void {
  form.frameInterval = typeof value === "number" ? value : null;
}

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
          :disabled="submitting || loading || importOutcomeUnknown"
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
              :disabled="submitting || importComplete || importOutcomeUnknown"
            />
          </a-form-item>
          <a-form-item name="format" :label="tr('dataFormat')" required>
            <a-select
              v-model:value="form.format"
              :options="formatOptions"
              :disabled="
                !form.dataType ||
                formatOptions.length === 1 ||
                submitting ||
                importComplete ||
                importOutcomeUnknown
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
            <a-radio-group
              v-model:value="form.source"
              :disabled="submitting || importComplete || importOutcomeUnknown"
            >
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
              :accept="realImageImport ? '.zip' : '.zip,.rar,.7z,.tar.gz'"
              :before-upload="handleBeforeUpload"
              :show-upload-list="false"
              :max-count="1"
              :multiple="false"
              :disabled="submitting || importComplete || importOutcomeUnknown"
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
              <template v-if="realImageImport">
                <div>{{ tr("searchImageFormatsHint") }}</div>
                <div>{{ tr("searchImageSizeHint") }}</div>
              </template>
              <template v-else>
                <div>
                  {{
                    t("datasetManagement.create.upload.supportedFormatsHint")
                  }}
                </div>
                <div>
                  {{ t("datasetManagement.create.upload.maxSizeHint") }}
                </div>
              </template>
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
            <a-form-item :label="tr('fileAddress')" class="dcp-storage-field">
              <div class="dcp-storage-row gap-8">
                <a-input
                  class="dcp-storage-input"
                  :value="storageAddressPrefix"
                  readonly
                  :aria-label="tr('fileAddress')"
                  :title="merchantName"
                  :disabled="!storageAvailable || submitting"
                />
                <a-tooltip :title="foldersLoaded ? tr('rescan') : tr('scan')">
                  <a-button
                    :loading="scanning"
                    :disabled="!form.format || !storageAvailable || submitting"
                    :aria-label="foldersLoaded ? tr('rescan') : tr('scan')"
                    @click="handleScan"
                    ><template #icon><SearchOutlined /></template
                  ></a-button>
                </a-tooltip>
                <a-alert
                  v-if="folderError"
                  type="error"
                  show-icon
                  :message="folderError"
                  class="dcp-storage-error"
                />
              </div>
            </a-form-item>
            <a-empty
              v-if="foldersLoaded && !folders.length && !folderCursor"
              :description="tr('foldersEmpty')"
              class="dcp-folder-list m-b-20"
            />
            <section v-if="foldersLoaded" class="dcp-folder-list m-b-20">
              <a-radio-group
                v-model:value="form.directory"
                :aria-label="tr('foldersTitle')"
                class="flex-column gap-8"
              >
                <a-radio
                  v-for="folder in folders"
                  :key="folder.path"
                  :value="folder.path"
                  :disabled="submitting || scanning"
                >
                  <FolderOutlined class="m-r-8" />{{ folder.name }}
                </a-radio>
              </a-radio-group>
              <a-button
                v-if="folderCursor"
                class="m-t-12"
                :loading="scanning"
                @click="handleMoreFolders"
                >{{ tr("foldersMore") }}</a-button
              >
              <p v-if="form.directory" class="m-t-12">
                {{
                  tr(
                    storageDesignAvailable
                      ? "storageImportDesign"
                      : "storageImportPending",
                  )
                }}
              </p>
            </section>
          </template>
          <a-form-item
            v-if="isVideo"
            :label="tr('interval')"
            :extra="tr('intervalTip')"
          >
            <a-input-number
              :value="form.frameInterval ?? undefined"
              :min="0.01"
              :placeholder="tr('intervalPlaceholder')"
              @update:value="handleFrameIntervalChange"
            />
          </a-form-item>
          <a-form-item v-if="processingAvailable">
            <div class="dcp-vector-row flex-between items-center gap-12">
              <div class="flex-wrap items-center gap-8">
                <a-tooltip :title="tr('vectorTip')">
                  <strong class="font-base">{{
                    t("semanticSearch.autoVector")
                  }}</strong>
                </a-tooltip>
                <span
                  v-if="form.dataType === 'autonomous' && form.autoVector"
                  class="dcp-processing-hint font-sm"
                  >{{ tr("mainViewOnly") }}</span
                >
              </div>
              <a-switch
                v-model:checked="form.autoVector"
                :aria-label="t('semanticSearch.autoVector')"
              />
            </div>
          </a-form-item>
          <a-form-item v-if="processingAvailable">
            <DatasetPromptFields
              v-model="annotation"
              :disabled="submitting || importOutcomeUnknown"
            >
              <template #hint>
                <span
                  v-if="form.dataType === 'autonomous' && annotation.enabled"
                  class="dcp-processing-hint font-sm"
                  >{{ tr("mainViewOnly") }}</span
                >
              </template>
            </DatasetPromptFields>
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
          <a-alert
            v-if="importStatus"
            :type="importStatusType"
            :message="importStatus"
            show-icon
            class="dcp-import-status m-b-20"
            ><template v-if="importOutcomeUnknown" #action>
              <a-button :disabled="false" @click="handleBack">{{
                tr("checkDatasetList")
              }}</a-button>
            </template></a-alert
          >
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
          :disabled="loading || importOutcomeUnknown"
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
/* 解除公共壳720px表单上限，完整容纳800px地址及右侧扫描按钮。 */
.dataset-create-page :deep(.afp-card .app-form-page-form) {
  width: 100%;
}
/* 仅放宽文件地址字段，其他表单控件保留公共壳的400px规范。 */
.dataset-create-page
  .dcp-storage-field
  :deep(.ant-form-item-control-input-content) {
  width: 100%;
  max-width: none;
}
/* 地址包含整个s3路径；窄屏只缩地址框，扫描图标始终可见。 */
.dcp-storage-row {
  display: grid;
  grid-template-columns: minmax(0, 800px) max-content;
  align-items: center;
  width: 100%;
}
.dcp-storage-row .dcp-storage-input {
  width: 100%;
  min-width: 0;
}
/* 提示与地址共用第一列，任何可用宽度下都保持左右边缘一致。 */
.dcp-storage-error {
  grid-column: 1;
  min-width: 0;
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
.dcp-import-status {
  width: 800px;
  max-width: 100%;
}
.dcp-folder-list {
  max-width: 840px;
  overflow-wrap: anywhere;
}
.dcp-vector-row {
  width: 400px;
  max-width: 100%;
}
.dcp-processing-hint {
  color: var(--dm-text-3);
}
</style>
