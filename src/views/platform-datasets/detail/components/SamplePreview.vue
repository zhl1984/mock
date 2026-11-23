<template>
  <a-card size="small" class="platform-sample-preview" :title="sample.name">
    <pre v-if="sample.text" class="psp-text">{{ sample.text }}</pre>
    <a-select
      v-if="fileOptions.length > 1"
      v-model:value="filePath"
      :options="fileOptions"
      :aria-label="t('platformDatasets.file')"
      class="psp-assets"
    />
    <template v-if="file">
      <div class="psp-file">
        <div>
          <strong>{{ file.path }}</strong>
          <div v-if="file.size != null" class="psp-muted">
            {{ t("platformDatasets.size") }} {{ readableSize }}
          </div>
        </div>
        <a-button
          v-if="url"
          type="link"
          :loading="downloading"
          @click="handleDownload"
          >{{ t("platformDatasets.download") }}</a-button
        >
        <a-tag v-else>{{ t("platformDatasets.unavailable") }}</a-tag>
      </div>
      <a-spin :spinning="loadingPreview">
        <a-empty
          v-if="previewFailed || !url || file.kind === 'other'"
          :description="
            t(
              url
                ? 'platformDatasets.previewUnavailable'
                : 'platformDatasets.unavailable',
            )
          "
        />
        <a-image
          v-else-if="isImage"
          :src="previewUrl"
          :alt="file.path"
          class="psp-image"
          @error="handlePreviewError"
        />
        <audio
          v-else-if="file.kind === 'audio'"
          controls
          :src="url"
          preload="metadata"
          @error="handlePreviewError"
        ></audio>
        <video
          v-else-if="file.kind === 'video'"
          controls
          :src="url"
          preload="metadata"
          @error="handlePreviewError"
        ></video>
        <canvas
          v-else-if="needsCanvas"
          ref="canvas"
          class="psp-canvas"
          :aria-label="file.path"
        ></canvas>
        <pre v-else-if="textPreview" class="psp-text">{{ textPreview }}</pre>
      </a-spin>
    </template>
  </a-card>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { assetUrl } from "@/api/platform-datasets/assets";
import { message } from "ant-design-vue";
import type { CatalogStore } from "@/api/platform-datasets";
import type { CatalogSample } from "@/api/platform-datasets/catalog";
import { readAsset, saveDownload } from "@/api/platform-datasets/download";
import {
  dicomPixels,
  drawPointCloud,
  pointCoordinates,
} from "@/api/platform-datasets/preview";

const props = defineProps<{ sample: CatalogSample; catalog: CatalogStore }>();
const { t } = useI18n();
const filePath = ref("");
const fileOptions = computed(() =>
  props.sample.files.map(({ path }) => ({ label: path, value: path })),
);
const file = computed(
  () =>
    props.sample.files.find(({ path }) => path === filePath.value) ??
    props.sample.files[0],
);
const url = computed(() =>
  file.value ? assetUrl(props.catalog, file.value) : undefined,
);
const previewUrl = computed(() =>
  file.value?.preview
    ? assetUrl(props.catalog, { ...file.value, href: file.value.preview })
    : url.value,
);
const isImage = computed(
  () =>
    file.value?.kind === "image" ||
    (file.value?.kind === "dicom" && !!file.value.preview),
);
const needsCanvas = computed(
  () =>
    file.value?.kind === "pointCloud" ||
    (file.value?.kind === "dicom" && !file.value.preview),
);
const readableSize = computed(() =>
  new Intl.NumberFormat(undefined, {
    style: "unit",
    unit: "kilobyte",
    maximumFractionDigits: 1,
  }).format((file.value?.size ?? 0) / 1000),
);
const canvas = ref<HTMLCanvasElement>();
const textPreview = ref("");
const loadingPreview = ref(false),
  previewFailed = ref(false),
  downloading = ref(false);
let requestNumber = 0;
watch(
  () => props.sample.files,
  (files) => {
    filePath.value = files[0]?.path ?? "";
  },
  { immediate: true },
);
watch(file, loadPreview, { immediate: true });

/** 文件切换时丢弃上一个文件仍在加载的预览。 */
async function loadPreview(): Promise<void> {
  const request = ++requestNumber;
  const current = file.value;
  textPreview.value = "";
  previewFailed.value = false;
  loadingPreview.value = false;
  if (
    !current ||
    !url.value ||
    (!needsCanvas.value && (current.kind !== "text" || props.sample.text))
  )
    return;
  loadingPreview.value = true;
  try {
    const data = await readAsset(props.catalog, current);
    if (request !== requestNumber) return;
    if (current.kind === "text")
      textPreview.value = new TextDecoder().decode(data.slice(0, 32 * 1024));
    if (!canvas.value) return;
    if (current.kind === "pointCloud")
      drawPointCloud(canvas.value, pointCoordinates(data, current.path));
    if (current.kind === "dicom") {
      const image = dicomPixels(data);
      canvas.value.width = image.width;
      canvas.value.height = image.height;
      canvas.value.getContext("2d")?.putImageData(image, 0, 0);
    }
  } catch {
    if (request === requestNumber) handlePreviewError();
  } finally {
    if (request === requestNumber) loadingPreview.value = false;
  }
}

/** 格式不能解码时保留原文件下载。 */
function handlePreviewError(): void {
  previewFailed.value = true;
}

/** 下载当前选中的一份原文件。 */
async function handleDownload(): Promise<void> {
  const current = file.value;
  if (!current || downloading.value) return;
  downloading.value = true;
  try {
    saveDownload(
      new Blob([await readAsset(props.catalog, current)]),
      current.path.split("/").at(-1) ?? current.path,
    );
  } catch {
    void message.error(t("platformDatasets.downloadFailed"));
  } finally {
    downloading.value = false;
  }
}
</script>

<style scoped>
.platform-sample-preview {
  min-width: 0;
}
.psp-assets {
  width: min(100%, 400px);
  margin-bottom: 12px;
}
.psp-file {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  overflow-wrap: anywhere;
  margin-bottom: 12px;
}
.psp-muted {
  color: var(--dm-text-3);
}
.psp-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 360px;
  overflow: auto;
}
.psp-canvas,
video,
audio {
  display: block;
  max-width: 100%;
}
.psp-canvas,
video,
:deep(.psp-image) {
  max-height: 460px;
  object-fit: contain;
}
</style>
