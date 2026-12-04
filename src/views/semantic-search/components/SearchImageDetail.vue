<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import {
  LeftOutlined,
  RightOutlined,
  PlusOutlined,
  ArrowLeftOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
  ExpandOutlined,
  RotateRightOutlined,
  DownloadOutlined,
  BorderOutlined,
} from "@ant-design/icons-vue";
import {
  resolveSearchImageUrl,
  downloadSearchImage,
  type SearchSnapshot,
} from "@/api/semantic-search";
import { message } from "ant-design-vue";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useSearchText } from "../useText";
import type { TemporaryAnnotation } from "@/api/semantic-search/annotation";
import DetectionOverlay from "./DetectionOverlay.vue";
import ImageAnnotationPanel from "./ImageAnnotationPanel.vue";
const props = defineProps<{
  sampleId?: string;
  /** 数据集视频沿用全屏布局，并提供独立的播放画面和标题。 */
  detailTitle?: string;
  closeLabel?: string;
  ids: string[];
  snapshot?: SearchSnapshot;
  disabled?: boolean;
  annotation?: TemporaryAnnotation;
  annotationEnabled?: boolean;
  showAnnotations?: boolean;
  /** 数据集提供独立正式结果叠加；未传时保留检索临时标注的原渲染。 */
  externalOverlayKey?: string;
  externalOverlayAvailable?: boolean;
  /** 数据集预览直接提供当前页图片，未传时继续使用原检索Store。 */
  images?: {
    id: string;
    name: string;
    url: string;
    objectKey?: string;
    width?: number;
    height?: number;
  }[];
}>();
const emit = defineEmits<{
  close: [];
  move: [id: string];
  add: [id: string];
  retryAnnotation: [];
}>();
const store = useSemanticSearchStore();
const { tr } = useSearchText();
const dialog = ref<HTMLElement>();
const thumbnails = ref<HTMLElement>();
const stage = ref<HTMLElement>();
const stageSize = ref({ width: 0, height: 0 });
const boxesVisible = ref(true);
const selectedDetection = ref<string>();
/** 切换正式来源时重置目标高亮，防止不同版本同名ID沿用旧选择。 */
watch(
  () => props.externalOverlayKey,
  () => {
    selectedDetection.value = undefined;
    boxesVisible.value = true;
  },
);
const informationPanel = ref<string | number>("annotations");
let stageObserver: ResizeObserver | undefined;
/** 目标列表与图片检测框保持同一高亮；点击列表时显示被选框。 */
function handleDetection(id: string) {
  boxesVisible.value = true;
  selectedDetection.value = id;
  informationPanel.value = "annotations";
}
/** 使用容器内容区测量图片，叠框与原图共用尺寸，不受外层留白影响。 */
watch(stage, (element) => {
  stageObserver?.disconnect();
  if (!element) return;
  if (typeof ResizeObserver !== "undefined") {
    stageObserver = new ResizeObserver(([entry]) => {
      if (entry)
        stageSize.value = {
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        };
    });
    stageObserver.observe(element);
  }
});
const scale = ref(1);
const rotation = ref(0);
const originalSize = ref(false);
const failed = ref(false);
const availableImages = computed(() => props.images ?? store.images ?? []);
const image = computed(() =>
  availableImages.value.find((item) => item.id === props.sampleId),
);
const naturalSize = ref<{ width: number; height: number }>();
const width = computed(() =>
  image.value?.width && image.value.width > 0
    ? image.value.width
    : naturalSize.value?.width,
);
const height = computed(() =>
  image.value?.height && image.value.height > 0
    ? image.value.height
    : naturalSize.value?.height,
);
/** 只从当前实际加载的图片补齐显示尺寸，不将宽高写入业务记录。 */
function handleImageLoad(event: Event): void {
  const target = event.currentTarget;
  if (
    target instanceof HTMLImageElement &&
    target.naturalWidth > 0 &&
    target.naturalHeight > 0
  ) {
    naturalSize.value = {
      width: target.naturalWidth,
      height: target.naturalHeight,
    };
  }
}
const imageUrl = computed(() =>
  image.value
    ? props.images
      ? image.value.url
      : resolveSearchImageUrl(image.value.url)
    : "",
);
const imageStyle = computed(() => {
  const w = width.value ?? props.annotation?.result?.width;
  const h = height.value ?? props.annotation?.result?.height;
  const ratio =
    w && h && !originalSize.value
      ? Math.min(
          1,
          (stageSize.value.width || w) / w,
          (stageSize.value.height || h) / h,
        )
      : 1;
  return {
    transform: `scale(${scale.value}) rotate(${rotation.value}deg)`,
    width: w ? `${w * ratio}px` : undefined,
    height: h ? `${h * ratio}px` : undefined,
  };
});
/** 顺时针旋转当前图片，切图时归零。 */
function handleRotate(): void {
  rotation.value = (rotation.value + 90) % 360;
}
/** 在适应窗口与原始像素尺寸间切换，保留当前旋转。 */
function handleFit(original = false): void {
  originalSize.value = original;
  scale.value = 1;
}
/** 下载当前原图；使用链接触发下载，不改变详情页和选择状态。 */
async function handleDownload(): Promise<void> {
  if (!image.value) return;
  try {
    const url = URL.createObjectURL(await downloadSearchImage(imageUrl.value));
    const link = document.createElement("a");
    link.href = url;
    link.download = image.value.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    message.error(tr("downloadFailed"));
  }
}
const index = computed(() => props.ids.indexOf(props.sampleId ?? ""));
const candidate = computed(() =>
  store.candidates.find((item) => item.sampleId === props.sampleId),
);
const sources = computed(() =>
  store.datasets.filter((item) =>
    item.sampleIds.includes(props.sampleId ?? ""),
  ),
);
const hit = computed(() =>
  props.snapshot?.hits.find((item) => item.sampleId === props.sampleId),
);
const rerankHit = computed(() =>
  props.snapshot?.rerank?.results.find(
    (item) => item.sampleId === props.sampleId,
  ),
);
const thumbs = computed(() =>
  props.ids.flatMap((id) => {
    const item = availableImages.value.find((entry) => entry.id === id);
    return item
      ? [
          {
            id,
            name: item.name,
            url: props.images ? item.url : resolveSearchImageUrl(item.url),
          },
        ]
      : [];
  }),
);
let previousFocus: HTMLElement | null = null;
let bodyOverflow = "";
let scrollLocked = false;

/** 前后和缩略图只改变当前图片，保留列表页码、勾选及筛选。 */
function handleMove(offset: number): void {
  const id = props.ids[index.value + offset];
  if (id) emit("move", id);
}
/** 缩放只作用于当前大图，不再弹出第二个图片预览层。 */
function handleZoom(delta: number): void {
  scale.value = Math.max(
    0.5,
    Math.min(3, Math.round((scale.value + delta) * 100) / 100),
  );
}
/** 统一关闭由父级移除详情，不触碰候选及其他业务状态。 */
function handleClose(): void {
  emit("close");
}
/** 将焦点限制在单一详情层，键盘切图不改变底层图库选择。 */
function handleKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented) return;
  if (event.key === "Escape") {
    event.preventDefault();
    handleClose();
    return;
  }
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    // 原生滑杆和倍速选择先处理方向键，避免同时切换样本。
    if (
      props.detailTitle &&
      event.target instanceof HTMLElement &&
      event.target.closest("input, select, textarea, [role='combobox']")
    )
      return;
    event.preventDefault();
    handleMove(event.key === "ArrowLeft" ? -1 : 1);
    return;
  }
  if (event.key !== "Tab") return;
  const buttons = [
    ...(dialog.value?.querySelectorAll<HTMLButtonElement>(
      props.detailTitle
        ? "button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex='0']"
        : "button:not(:disabled)",
    ) ?? []),
  ];
  const first = buttons[0];
  const last = buttons.at(-1);
  if (!first || !last) return;
  if (
    event.shiftKey &&
    (document.activeElement === first ||
      document.activeElement === dialog.value)
  ) {
    event.preventDefault();
    last.focus();
  } else if (
    !event.shiftKey &&
    (document.activeElement === last || document.activeElement === dialog.value)
  ) {
    event.preventDefault();
    first.focus();
  }
}
/** 详情关闭/卸载时恢复底层滚动与触发按钮焦点，避免遮罩残留。 */
function restorePage(): void {
  if (!scrollLocked) return;
  document.body.style.overflow = bodyOverflow;
  scrollLocked = false;
  if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
}
watch(
  () => Boolean(image.value),
  async (open) => {
    if (!open) {
      restorePage();
      return;
    }
    // Every newly opened detail starts with annotations when available.
    informationPanel.value = props.showAnnotations ? "annotations" : "file";
    previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    scrollLocked = true;
    await nextTick();
    dialog.value?.focus({ preventScroll: true });
  },
  { immediate: true },
);
watch(
  () => props.showAnnotations,
  (visible) => {
    // Keep file information open when the scene prompt is cleared with the detail still open.
    if (!visible && informationPanel.value === "annotations")
      informationPanel.value = "file";
  },
);
watch(
  () => props.sampleId,
  async () => {
    scale.value = 1;
    rotation.value = 0;
    originalSize.value = false;
    failed.value = false;
    selectedDetection.value = undefined;
    boxesVisible.value = true;
    naturalSize.value = undefined;
    await nextTick();
    // 多图时保持当前缩略图可见；不滚动底层业务列表。
    thumbnails.value
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  },
);
onBeforeUnmount(() => {
  stageObserver?.disconnect();
  restorePage();
});
</script>
<template>
  <Teleport to="body">
    <section
      v-if="image"
      ref="dialog"
      class="search-image-detail font-base"
      role="dialog"
      aria-modal="true"
      :aria-label="detailTitle || tr('detail')"
      tabindex="-1"
      @keydown="handleKeydown"
    >
      <div class="sid-viewer">
        <div
          ref="stage"
          class="sid-stage"
          :class="{ 'sid-stage--media': $slots.media }"
          @click.self="handleClose"
        >
          <slot v-if="$slots.media" name="media" />
          <div v-else-if="!failed" class="sid-image-frame" :style="imageStyle">
            <img
              class="sid-original"
              :src="imageUrl"
              :alt="image.name"
              draggable="false"
              @error="failed = true"
              @load="handleImageLoad"
            />
            <slot
              name="overlay"
              :visible="boxesVisible"
              :selected-object="selectedDetection"
              :select-object="handleDetection"
            >
              <DetectionOverlay
                v-if="boxesVisible && annotation?.result"
                :annotation="annotation.result"
                :selected="selectedDetection"
                @select="handleDetection"
              />
            </slot>
          </div>
          <span v-else class="sid-failure">{{ tr("imageLoadFailed") }}</span>
          <a-tooltip :title="closeLabel || tr('closePreview')"
            ><button
              class="sid-circle sid-back"
              type="button"
              :aria-label="closeLabel || tr('closePreview')"
              @click="handleClose"
            >
              <ArrowLeftOutlined /></button
          ></a-tooltip>
          <a-tooltip :title="tr('previous')"
            ><button
              class="sid-circle sid-previous"
              type="button"
              :disabled="index <= 0"
              :aria-label="tr('previous')"
              @click="handleMove(-1)"
            >
              <LeftOutlined /></button
          ></a-tooltip>
          <a-tooltip :title="tr('next')"
            ><button
              class="sid-circle sid-next"
              type="button"
              :disabled="index >= ids.length - 1"
              :aria-label="tr('next')"
              @click="handleMove(1)"
            >
              <RightOutlined /></button
          ></a-tooltip>
          <div v-if="!$slots.media" class="sid-zoom items-center gap-8">
            <a-tooltip
              v-if="
                externalOverlayAvailable || annotation?.result?.objects.length
              "
              :title="tr('showDetectionBoxes')"
            >
              <button
                class="sid-tool"
                :class="{ 'sid-tool--active': boxesVisible }"
                type="button"
                :aria-label="tr('showDetectionBoxes')"
                :aria-pressed="boxesVisible"
                @click="boxesVisible = !boxesVisible"
              >
                <BorderOutlined />
              </button>
            </a-tooltip>
            <a-tooltip :title="tr('rotateImage')"
              ><button
                class="sid-tool"
                type="button"
                :aria-label="tr('rotateImage')"
                @click="handleRotate"
              >
                <RotateRightOutlined /></button
            ></a-tooltip>
            <span class="sid-divider" aria-hidden="true" />
            <a-tooltip :title="tr('zoomOut')"
              ><button
                class="sid-tool"
                type="button"
                :disabled="scale <= 0.5"
                :aria-label="tr('zoomOut')"
                @click="handleZoom(-0.25)"
              >
                <ZoomOutOutlined /></button
            ></a-tooltip>
            <span class="font-sm">{{ Math.round(scale * 100) }}%</span>
            <a-tooltip :title="tr('zoomIn')"
              ><button
                class="sid-tool"
                type="button"
                :disabled="scale >= 3"
                :aria-label="tr('zoomIn')"
                @click="handleZoom(0.25)"
              >
                <ZoomInOutlined /></button
            ></a-tooltip>
            <span class="sid-divider" aria-hidden="true" />
            <a-tooltip :title="tr('fitImage')"
              ><button
                class="sid-tool"
                type="button"
                :aria-label="tr('fitImage')"
                @click="handleFit()"
              >
                <ExpandOutlined /></button
            ></a-tooltip>
            <span class="sid-divider" aria-hidden="true" />
            <button
              class="sid-tool sid-tool--original"
              type="button"
              :aria-label="tr('originalImage')"
              @click="handleFit(true)"
            >
              {{ tr("originalImage") }}
            </button>
            <a-tooltip :title="tr('downloadImage')"
              ><button
                class="sid-tool"
                type="button"
                :aria-label="tr('downloadImage')"
                @click="handleDownload"
              >
                <DownloadOutlined /></button
            ></a-tooltip>
          </div>
        </div>
        <nav
          ref="thumbnails"
          class="sid-thumbnails"
          :aria-label="tr('thumbnailNavigation')"
        >
          <button
            v-for="thumb in thumbs"
            :key="thumb.id"
            class="sid-thumbnail"
            :aria-current="thumb.id === sampleId"
            :aria-label="tr('view') + ' ' + thumb.id"
            type="button"
            @click="emit('move', thumb.id)"
          >
            <img
              v-if="thumb.url"
              :src="thumb.url"
              :alt="thumb.name"
              loading="lazy"
            />
            <span v-else class="sid-thumbnail-name">{{ thumb.name }}</span>
          </button>
        </nav>
      </div>
      <aside class="sid-information">
        <header class="sid-header flex-between items-center gap-12 pd-20">
          <h2 class="font-lg font-bold m-0">
            {{ detailTitle || tr("detail") }}
          </h2>
          <span class="sid-muted font-sm"
            >{{ index + 1 }} / {{ ids.length }}</span
          >
        </header>
        <div
          class="sid-content pd-20"
          :class="{
            'sid-content--sections': !$slots.information,
            'sid-content--custom-information': Boolean($slots.information),
          }"
        >
          <slot
            name="information"
            :width="width"
            :height="height"
            :selected-object="selectedDetection"
            :select-object="handleDetection"
          >
            <a-collapse
              v-model:active-key="informationPanel"
              class="sid-info-sections"
              accordion
              ghost
              :destroy-inactive-panel="true"
              expand-icon-position="end"
            >
              <a-collapse-panel
                v-if="showAnnotations"
                key="annotations"
                :header="tr('annotationInformation')"
              >
                <ImageAnnotationPanel
                  :entry="annotation"
                  :enabled="annotationEnabled"
                  :selected="selectedDetection"
                  @select="handleDetection"
                  @retry="emit('retryAnnotation')"
                />
              </a-collapse-panel>
              <a-collapse-panel key="file" :header="tr('fileInformation')">
                <dl class="sid-file-information flex-column gap-16 m-0">
                  <div class="flex-column gap-8">
                    <dt class="font-base font-bold">{{ tr("imageName") }}</dt>
                    <dd class="sid-break font-xs m-0">{{ image.name }}</dd>
                  </div>
                  <div class="flex-column gap-8">
                    <dt class="font-base font-bold">{{ tr("storagePath") }}</dt>
                    <dd class="sid-break font-xs m-0">
                      {{ image.objectKey || "--" }}
                    </dd>
                  </div>
                  <div class="flex-column gap-8">
                    <dt class="font-base font-bold">{{ tr("resolution") }}</dt>
                    <dd class="font-xs m-0">
                      {{ width ?? "--" }} × {{ height ?? "--" }}
                    </dd>
                  </div>
                  <div class="flex-column gap-8">
                    <dt class="font-base font-bold">
                      {{ tr("sourceDataset") }}
                    </dt>
                    <dd class="flex-column gap-8 font-xs m-0">
                      <span
                        v-for="source in sources"
                        :key="source.id"
                        class="sid-break"
                        >{{ source.name }}</span
                      >
                      <span v-if="!sources.length">{{
                        tr("sourceDeleted")
                      }}</span>
                    </dd>
                  </div>
                </dl>
                <section
                  class="sid-query-information m-t-20"
                  :aria-label="tr('sourceQueries')"
                >
                  <h3 class="font-base font-bold m-0 m-b-16">
                    {{ tr("sourceQueries") }}
                  </h3>
                  <dl
                    v-if="hit || rerankHit"
                    class="flex-column gap-16 m-0 m-b-16"
                  >
                    <div v-if="hit" class="flex-column gap-8">
                      <dt class="font-base font-bold">
                        {{ tr("vectorScore") }}
                      </dt>
                      <dd class="m-0">{{ hit.score.toFixed(3) }}</dd>
                    </div>
                    <div v-if="rerankHit" class="flex-column gap-8">
                      <dt class="font-base font-bold">
                        {{ tr("rerankScore") }}
                      </dt>
                      <dd class="m-0">
                        {{ rerankHit.rerankScore.toFixed(3) }}
                      </dd>
                    </div>
                  </dl>

                  <a-empty
                    v-if="!candidate?.contexts.length && !snapshot"
                    class="m-0"
                    :description="tr('noHistory')"
                  />
                  <div
                    v-for="(context, contextIndex) in candidate?.contexts ?? []"
                    :key="context.searchId + '-' + contextIndex"
                    class="sid-context pd-b-16"
                  >
                    <span>{{ context.query }}</span>
                    <div class="sid-muted font-sm m-t-8">
                      {{ tr("threshold") }} {{ context.threshold }} ·
                      {{ tr("score") }}
                      {{ context.score.toFixed(3) }}
                    </div>
                    <div
                      v-if="context.rerankScore !== undefined"
                      class="sid-muted font-sm m-t-8"
                    >
                      {{ tr("rerankScore") }}
                      {{ context.rerankScore.toFixed(3) }} ·
                      {{ tr("rerankThreshold") }}
                      {{
                        context.rerankThreshold ??
                        tr("rerankThresholdPlaceholder")
                      }}
                    </div>
                    <div
                      v-if="context.rerankModel"
                      class="sid-muted font-sm m-t-8 sid-break"
                    >
                      {{ tr("rerankRevision") }} {{ context.rerankModel }} ·
                      {{ context.rerankRevision }}
                    </div>
                  </div>
                  <div
                    v-if="!candidate && snapshot"
                    class="sid-context pd-b-16"
                  >
                    {{ snapshot.query.text }}
                  </div>
                </section>
              </a-collapse-panel>
            </a-collapse>
          </slot>
        </div>
        <footer v-if="snapshot" class="sid-footer pd-20">
          <a-button
            type="primary"
            block
            :disabled="disabled || !!candidate"
            @click="emit('add', image.id)"
            ><PlusOutlined />{{ candidate ? tr("in") : tr("add") }}</a-button
          >
        </footer>
      </aside>
    </section>
  </Teleport>
</template>
<style scoped>
/* 单层大图与详情并排；右侧信息随平台主题，左侧用图片查看器遮罩。 */
.search-image-detail {
  position: fixed;
  inset: 0;
  z-index: 2100;
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(320px, 24vw, 440px);
  background: rgb(17 22 27 / 90%);
  outline: none;
}
.sid-viewer {
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template-rows: minmax(0, 1fr) 100px;
}
.sid-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;
  min-height: 0;
  padding: 80px 80px 24px;
}
.sid-stage--media {
  overflow: hidden;
  padding: 0;
}
.sid-thumbnail-name {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: white;
}
/* 叠框与图片共用变换容器，旋转、原图及适应窗口不会分离。 */
.sid-image-frame {
  position: relative;
  flex: 0 0 auto;
  transform-origin: center;
}
.sid-original {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.sid-tool--active {
  background: var(--dm-primary);
}
.sid-failure {
  color: white;
}
.sid-circle,
.sid-tool {
  border: 0;
  color: white;
  background: rgb(0 0 0 / 38%);
  display: grid;
  place-items: center;
  cursor: pointer;
}
.sid-circle {
  position: absolute;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  font-size: inherit;
}
.sid-circle:hover:not(:disabled),
.sid-tool:hover:not(:disabled) {
  background: rgb(0 0 0 / 65%);
}
.sid-circle:focus-visible,
.sid-tool:focus-visible,
.sid-thumbnail:focus-visible {
  outline: 2px solid var(--dm-primary);
  outline-offset: 3px;
}
.sid-circle:disabled,
.sid-tool:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.sid-back {
  left: 24px;
  top: 24px;
}
.sid-previous {
  left: 24px;
  top: calc(50% - 22px);
}
.sid-next {
  right: 24px;
  top: calc(50% - 22px);
}
.sid-zoom {
  position: absolute;
  top: 12px;
  right: 16px;
  z-index: 2;
  color: white;
  background: rgb(0 0 0 / 48%);
  border-radius: 6px;
  padding: 4px 8px;
}
.sid-tool {
  width: 32px;
  height: 32px;
  background: transparent;
  border-radius: 4px;
}
.sid-tool--original {
  width: 48px;
}
.sid-divider {
  width: 1px;
  height: 20px;
  background: rgb(255 255 255 / 30%);
}
.sid-thumbnails {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 12px 24px;
  background: rgb(0 0 0 / 75%);
  overflow-x: auto;
}
.sid-thumbnail {
  flex: 0 0 96px;
  height: 68px;
  padding: 2px;
  border: 2px solid transparent;
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
}
.sid-thumbnail[aria-current="true"] {
  border-color: var(--dm-primary);
}
.sid-thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.sid-information {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
.sid-header {
  flex-shrink: 0;
  border-bottom: 1px solid var(--dm-border-2);
}
.sid-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
/* 自定义栏目自带顶部间距，避免首项叠加外层20px而比后续栏目更空。 */
.sid-content--custom-information {
  padding-top: 0;
}
/* 展开区独立滚动，两部分标题固定可见，数据集专属信息插槽继续原有滚动方式。 */
.sid-content--sections {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.sid-info-sections {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.sid-info-sections > :deep(.ant-collapse-item) {
  flex-shrink: 0;
}
.sid-info-sections > :deep(.ant-collapse-item-active) {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.sid-info-sections > :deep(.ant-collapse-item > .ant-collapse-header) {
  flex-shrink: 0;
}
.sid-info-sections > :deep(.ant-collapse-item > .ant-collapse-content-active) {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.sid-info-sections > :deep(.ant-collapse-item > .ant-collapse-header) {
  padding: 0 0 16px;
  font-weight: 600;
}
.sid-info-sections
  > :deep(.ant-collapse-item + .ant-collapse-item > .ant-collapse-header) {
  padding-top: 16px;
}
.sid-info-sections
  > :deep(
    .ant-collapse-item > .ant-collapse-content > .ant-collapse-content-box
  ) {
  padding: 0 0 16px;
}
.sid-muted {
  color: var(--dm-text-3);
}
.sid-break {
  overflow-wrap: anywhere;
}
.sid-context {
  border-bottom: 1px solid var(--dm-border-2);
  overflow-wrap: anywhere;
}
.sid-footer {
  flex-shrink: 0;
  border-top: 1px solid var(--dm-border-2);
}
@media (max-width: 800px) {
  .search-image-detail {
    grid-template-columns: minmax(0, 1fr) 280px;
  }
  .sid-stage {
    padding: 64px 48px;
  }
  .sid-circle {
    width: 32px;
    height: 32px;
  }
  .sid-back,
  .sid-previous {
    left: 8px;
  }
  .sid-next {
    right: 8px;
  }
}
@media (max-width: 560px) {
  .search-image-detail {
    grid-template-columns: 1fr;
    grid-template-rows: 58% 42%;
  }
  .sid-viewer {
    grid-template-rows: minmax(0, 1fr) 76px;
  }
  .sid-thumbnails {
    padding: 8px 12px;
  }
  .sid-thumbnail {
    height: 52px;
    flex-basis: 76px;
  }
}
</style>
