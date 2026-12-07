<script setup lang="ts">
import type { ImageLoadMode, ImageTransition } from "@/components/Image/types";
import { ref, watch, onBeforeUnmount, nextTick } from "vue";
import { useI18n } from "vue-i18n";
import ImageViewer from "@/components/Image/ImageViewer.vue";
import type { ImageSource } from "@/components/Image/types";
import { Button as AButton } from "ant-design-vue";
import { ArrowLeftOutlined } from "@ant-design/icons-vue";
defineOptions({ name: "ImagePreviewOverlay" });
const props = withDefaults(
  defineProps<{
    visible: boolean;
    data: ImageSource | ImageSource[];
    index?: number;
    loadMode?: ImageLoadMode;
    transition?: ImageTransition;
    loadStrategy?: "on-demand" | "preload";
  }>(),
  {
    loadMode: "direct",
    transition: "thumbnail",
    index: 0,
    loadStrategy: "on-demand",
  },
);
const emit = defineEmits<{
  "update:visible": [value: boolean];
  change: [value: number];
}>();
const { t } = useI18n();
const current = ref(0);
const dialog = ref<HTMLElement>();
let previous: HTMLElement | null = null;
/** Closing is controlled by the parent binding. */
function close() {
  emit("update:visible", false);
}
/** Trap keyboard focus inside the visible dialog. */
function keydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.stopPropagation();
    close();
  }
  if (event.key !== "Tab") return;
  const items = dialog.value?.querySelectorAll<HTMLElement>(
    'button:not(:disabled),a[href],input,select,textarea,[tabindex="0"]',
  );
  const first = items?.[0];
  const last = items?.[items.length - 1];
  if (!first || !last) {
    event.preventDefault();
    return;
  }
  if (
    event.shiftKey &&
    (document.activeElement === first ||
      document.activeElement === dialog.value)
  ) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
/** Every open starts from index; closing restores the trigger's focus. */
watch(
  () => props.visible,
  async (visible) => {
    if (visible) {
      previous =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      current.value = props.index;
      await nextTick();
      if (props.visible) dialog.value?.focus();
    } else previous?.focus();
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  if (props.visible) previous?.focus();
});
</script>
<template>
  <Teleport to="body"
    ><div
      v-if="visible"
      ref="dialog"
      class="image-preview-overlay"
      role="dialog"
      aria-modal="true"
      :aria-label="t('imageViewer.title')"
      tabindex="-1"
      @keydown="keydown"
    >
      <AButton
        class="ipo-close"
        shape="circle"
        type="text"
        :aria-label="t('imageViewer.close')"
        @click="close"
      >
        <ArrowLeftOutlined
      /></AButton>
      <div class="ipo-main">
        <ImageViewer
          v-model:value="current"
          :data="data"
          :load-strategy="loadStrategy"
          :load-mode="loadMode"
          :transition="transition"
          @change="emit('change', $event)"
        />
      </div>
      <aside v-if="$slots.right" class="ipo-right">
        <slot name="right" />
      </aside></div
  ></Teleport>
</template>
<style scoped>
.image-preview-overlay {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  --iv-background: transparent;
  --iv-foreground: #fff;
  --iv-toolbar-background: rgba(0, 0, 0, 0.48);
  --iv-control-background: rgba(0, 0, 0, 0.32);
  --iv-strip-background: rgba(0, 0, 0, 0.72);
  background: rgba(0, 0, 0, 0.82);
  color: #fff;
  overscroll-behavior: contain;
}
.ipo-main {
  flex: 1;
  min-width: 0;
  height: 100%;

  box-sizing: border-box;
}
.ipo-right {
  width: 320px;
  max-width: 40vw;
  overflow: auto;
  border-left: 1px solid var(--dm-border);
}
.ipo-close {
  position: absolute;
  top: 24px;
  left: 24px;
  z-index: 1;
  cursor: pointer;
  width: 44px;
  height: 44px;
  color: #fff;
  background: rgba(0, 0, 0, 0.32);
}
:global(body:has(.image-preview-overlay)) {
  overflow: hidden;
}
</style>
