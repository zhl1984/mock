<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { UploadOutlined } from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import {
  createSearchImport,
  scanRemoteStorage,
  liveSearchEnabled,
  type StorageScan,
} from "@/api/semantic-search";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useDatasetStore } from "@/stores/dataset";
import { useSearchText } from "@/views/semantic-search/useText";
const router = useRouter();
const store = useSemanticSearchStore();
const datasetStore = useDatasetStore();
const { tr } = useSearchText();
const { t } = useI18n();
const name = ref("");
const description = ref("");
const sceneIds = ref<number[]>([]);
const autoVector = ref(false);
const source = ref<"browser" | "storage">("browser");
const mode = ref("files");
const files = ref<File[]>([]);
const connection = ref<string>();
const prefix = ref("");
const scanned = ref(false);
const scanResult = ref<StorageScan>();
const scanning = ref(false);
const saving = ref(false);
const progress = ref(0);
const fileInput = ref<HTMLInputElement>();
const sceneOptions = computed(() =>
  store.scenes.map((s) => ({ value: s.id, label: s.name })),
);
const connections = computed(
  () =>
    store.state?.settings.connections
      .filter((c) => c.enabled)
      .map((c) => ({ value: c.id, label: `${c.name} / ${c.bucket}` })) ?? [],
);
const count = computed(() =>
  source.value === "storage"
    ? (scanResult.value?.count ?? 0)
    : files.value.length,
);
const label = computed(() =>
  files.value.length
    ? `${files.value.length} · ${files.value[0]?.name}`
    : t("datasetManagement.create.upload.select"),
);
/** 保留所选File对象，通过API分块上传，重试可使用相同文件断点。 */
function chooseFiles(event: Event) {
  const input = event.target;
  if (input instanceof HTMLInputElement) files.value = [...(input.files ?? [])];
}
/** 拖入图片复用文件选择流程，提交前不自动发起网络上传。 */
function handleDrop(event: DragEvent): void {
  files.value = [...(event.dataTransfer?.files ?? [])];
}
/** 先扫描真实桶目录，配置改变后必须重新确认导入范围。 */
async function scan() {
  const selected = store.state?.settings.connections.find(
    (item) => item.id === connection.value,
  );
  if (!selected) {
    message.warning(tr("required"));
    return;
  }
  scanning.value = true;
  scanned.value = false;
  try {
    scanResult.value = await scanRemoteStorage({
      ...selected,
      prefix: prefix.value,
    });
    scanned.value = true;
  } catch (error) {
    message.error(error instanceof Error ? error.message : tr("failed"));
  } finally {
    scanning.value = false;
  }
}
/** 实际上传和导入完成后跳转详情，向量按配置在后台异步生成。 */
async function submit() {
  if (saving.value) return;
  if (
    !name.value.trim() ||
    !count.value ||
    (source.value === "storage" && !scanned.value)
  ) {
    message.warning(tr(source.value === "storage" ? "scanFirst" : "required"));
    return;
  }
  saving.value = true;
  progress.value = 0;
  try {
    const item = await createSearchImport({
      name: name.value,
      description: description.value,
      sceneIds: [...sceneIds.value],
      autoVector: autoVector.value,
      source: source.value,
      count: count.value,
      files: files.value,
      scanId: scanResult.value?.id,
      onProgress: (value) => {
        progress.value = value;
      },
    });
    progress.value = 100;
    await store.refresh();
    await datasetStore
      .refresh()
      .catch(() => message.warning(tr("realDatasetUnavailable")));
    message.success(tr("imported"));
    void router.push(`/dataset-management/${item.id}`);
  } catch (error) {
    message.error(error instanceof Error ? error.message : tr("failed"));
  } finally {
    saving.value = false;
  }
}
onMounted(() => store.refresh().catch(() => message.error(tr("loadFailed"))));
</script>
<template>
  <DmAppFormPageShell>
    <a-form class="app-form-page-form" layout="vertical" :disabled="saving">
      <a-form-item :label="tr('name')" required
        ><a-input v-model:value="name" :placeholder="tr('namePlaceholder')"
      /></a-form-item>
      <a-form-item :label="tr('scenes')"
        ><a-select
          v-model:value="sceneIds"
          mode="multiple"
          :options="sceneOptions"
          :placeholder="tr('selectScene')"
      /></a-form-item>
      <a-form-item :label="tr('importSource')"
        ><a-radio-group v-model:value="source"
          ><a-radio-button value="browser">{{
            tr("browserSource")
          }}</a-radio-button
          ><a-radio-button value="storage">{{
            tr("storageSource")
          }}</a-radio-button></a-radio-group
        ></a-form-item
      >
      <template v-if="source === 'browser'"
        ><a-form-item :label="tr('uploadMode')"
          ><a-radio-group v-model:value="mode" @change="files = []"
            ><a-radio value="files">{{ tr("files") }}</a-radio
            ><a-radio value="folder">{{ tr("folder") }}</a-radio
            ><a-radio value="archive">{{
              tr("archive")
            }}</a-radio></a-radio-group
          ></a-form-item
        ><a-form-item
          :label="t('datasetManagement.create.fields.file')"
          required
          ><button
            type="button"
            class="sif-upload font-base"
            @dragover.prevent
            @drop.prevent="handleDrop"
            @click="fileInput?.click()"
          >
            <UploadOutlined class="sif-upload-icon" /><span
              class="sif-upload-name"
              >{{ label }}</span
            ></button
          ><input
            :key="mode"
            ref="fileInput"
            type="file"
            class="sif-file-input"
            hidden
            :multiple="mode !== 'archive'"
            :webkitdirectory="mode === 'folder' ? true : undefined"
            :accept="mode === 'archive' ? '.zip' : 'image/jpeg,image/png'"
            @change="chooseFiles" /></a-form-item
      ></template>
      <template v-else
        ><a-form-item :label="tr('connections')" required
          ><a-select
            v-model:value="connection"
            :options="connections"
            @change="scanned = false" /></a-form-item
        ><a-form-item :label="tr('prefix')" required
          ><a-input
            v-model:value="prefix"
            @change="scanned = false" /></a-form-item
        ><a-button class="m-b-20" :loading="scanning" @click="scan">{{
          tr("scan")
        }}</a-button
        ><a-alert
          v-if="scanned"
          type="info"
          :message="
            tr('realScanSummary', {
              count: scanResult?.count ?? 0,
              failed: scanResult?.failed ?? 0,
            })
          "
          class="m-b-20"
      /></template>
      <div class="sif-switch items-center flex-between m-b-8">
        <strong>{{ tr("autoVector") }}</strong
        ><a-switch v-model:checked="autoVector" />
      </div>
      <a-form-item :label="tr('description')"
        ><a-textarea
          v-model:value="description"
          class="app-description-textarea"
          :rows="1"
          :placeholder="tr('descriptionPlaceholder')"
      /></a-form-item>
      <a-progress v-if="saving" :percent="progress" status="active" />
    </a-form>
    <template #actions
      ><a-button type="primary" :loading="saving" @click="submit">{{
        liveSearchEnabled ? t("common.confirmAction") : tr("simulateImport")
      }}</a-button
      ><a-button
        :disabled="saving"
        @click="router.push('/dataset-management')"
        >{{ tr("cancel") }}</a-button
      ></template
    >
  </DmAppFormPageShell>
</template>
<style scoped>
.sif-upload {
  width: 400px;
  max-width: 100%;
  height: 120px;
  border: 1px dashed var(--dm-border);
  border-radius: 6px;
  background: var(--dm-fill-4);
  color: var(--dm-text-2);
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 32px;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.sif-upload:hover {
  border-color: var(--dm-primary);
}
/* 提高优先级以覆盖 Ant Design 表单的 input[type="file"] 显示规则。 */
.app-form-page-form .sif-file-input[type="file"] {
  display: none;
}
.sif-upload-icon {
  display: inline-flex;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
}
.sif-upload-icon :deep(svg) {
  width: 100%;
  height: 100%;
}
.sif-upload-name {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sif-muted {
  color: var(--dm-text-3);
}
.sif-switch {
  width: min(400px, 100%);
}
</style>
