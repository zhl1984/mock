<script setup lang="ts">
import type { ImageLoadMode, ImageTransition } from "@/components/Image/types";
import { computed, ref, watch, onBeforeUnmount } from "vue";
import { downloadImageApi } from "@/api/image";
import { useI18n } from "vue-i18n";
import { SkeletonImage } from "ant-design-vue";
defineOptions({ name: "ImageLoader" });
const props = withDefaults(
  defineProps<{
    src: string;
    loadMode?: ImageLoadMode;
    transition?: ImageTransition;
    thumbnail?: string;
    load?: boolean;
    alt?: string;
    retainPrevious?: boolean;
  }>(),
  {
    loadMode: "direct",
    transition: "skeleton",
    load: true,
    thumbnail: "",
    alt: "",
  },
);
const emit = defineEmits<{ load: []; error: [] }>();
const { t } = useI18n();
const displayed = ref("");
const loading = ref(false);
const failed = ref(false);

let sequence = 0;
let objectUrl = "";
let loadedSource = "";
/** Automatic transitions use blur only with a distinct thumbnail resource. */
const transitionName = computed(() =>
  showThumbnail.value ? "il-blur" : "il-fade",
);
const showThumbnail = computed(
  () =>
    (props.transition === "auto" || props.transition === "thumbnail") &&
    props.thumbnail &&
    true,
);
/** Revoke only URLs owned by this loader. */
function releaseUrl() {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = "";
}

/** Decode before replacing the placeholder; ignore obsolete requests. */
async function start() {
  if (!props.load || !props.src) return;
  const ticket = ++sequence;

  loading.value = true;
  failed.value = false;

  const image = new Image();
  let candidate = "";
  try {
    if (props.loadMode === "fetch") {
      const blob = await downloadImageApi(props.src);
      if (ticket !== sequence) return;
      candidate = URL.createObjectURL(blob);
    }
    image.src = candidate || props.src;
    await image.decode();
    if (ticket !== sequence) {
      if (candidate) URL.revokeObjectURL(candidate);
      return;
    }
    releaseUrl();
    objectUrl = candidate;
    displayed.value = image.src;
    loadedSource = props.src;
    emit("load");
  } catch {
    if (candidate) URL.revokeObjectURL(candidate);
    if (ticket === sequence) {
      failed.value = true;
      emit("error");
    }
  } finally {
    if (ticket === sequence) {
      loading.value = false;
    }
  }
}
/** A new URL invalidates previous work, including delayed indicators. */
watch(
  [() => props.src, () => props.loadMode],
  () => {
    sequence++;

    // Original-resolution upgrades retain the already decoded display image.
    if (!props.retainPrevious) {
      displayed.value = "";
      releaseUrl();
    }
    failed.value = false;
    loading.value = false;
    void start();
  },
  { immediate: true },
);
watch(
  () => props.load,
  (value) => {
    if (value && loadedSource !== props.src && !loading.value) void start();
  },
);
onBeforeUnmount(() => {
  sequence++;

  releaseUrl();
});
</script>
<template>
  <div
    class="image-loader"
    :class="{ 'il-static': transition === 'none' }"
    :aria-busy="loading"
  >
    <!-- The outgoing skeleton fades while the decoded image enters. -->
    <Transition name="il-fade" :css="transition !== 'none'">
      <SkeletonImage
        v-if="loading && !displayed && transition === 'skeleton'"
        class="il-skeleton ant-skeleton-active"
        aria-hidden="true"
      />
    </Transition>
    <img
      v-if="load && showThumbnail && !displayed"
      class="il-placeholder"
      :src="thumbnail"
      :alt="alt"
      draggable="false"
    />
    <Transition :name="transitionName" :css="transition !== 'none'"
      ><img
        v-if="displayed"
        :key="displayed"
        class="il-image"
        :src="displayed"
        :alt="alt"
        loading="lazy"
        draggable="false"
    /></Transition>

    <button v-if="failed" class="il-state" type="button" @click="start">
      {{ t("imageViewer.retry") }}
    </button>
  </div>
</template>
<style scoped>
.image-loader {
  background: var(--dm-bg-container);
  position: relative;
  width: 100%;
  height: 100%;
}
/* Both decoded images and thumbnails stay within the host's explicit size. */
.il-image,
.il-placeholder {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
.il-placeholder {
  filter: blur(4px);
}
/* Fill the host while retaining Ant Design's image icon and native animation. */
.il-skeleton {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.il-skeleton :deep(.ant-skeleton-element),
.il-skeleton :deep(.ant-skeleton-image) {
  width: 100%;
  height: 100%;
}
/* Keep the placeholder icon subtle without dimming the skeleton animation. */
/* Percentage dimensions resolve against the same image box; aspect-ratio keeps the icon square. */
.il-skeleton :deep(.ant-skeleton-image) {
}
.il-skeleton :deep(.ant-skeleton-image-svg) {
  width: 50% !important;
  height: 50% !important;
  opacity: 0.25;
}
.il-state {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: var(--dm-text);
  background: var(--dm-bg-container);
}
.il-fade-enter-active,
.il-fade-leave-active,
.il-blur-enter-active {
  transition:
    opacity 250ms ease,
    filter 250ms ease;
}
.il-fade-enter-from,
.il-fade-leave-to,
.il-blur-enter-from {
  opacity: 0;
}
.il-blur-enter-from {
  filter: blur(4px);
}
@media (prefers-reduced-motion: reduce) {
  .il-skeleton :deep(.ant-skeleton-image) {
    animation: none;
  }
  .il-fade-enter-active,
  .il-fade-leave-active,
  .il-blur-enter-active {
    transition: none;
  }
}
</style>
