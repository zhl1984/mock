<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import type { ImageDetail, SceneImage } from "@/api/scenario-search";
import ImagePreviewOverlay from "@/components/Image/ImagePreviewOverlay.vue";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";

const props = defineProps<{
  items: SceneImage[];
  initialIndex: number;
  recordId: number;
  offset: number;
  total: number;
  loadDetail: (frameId: number, recordId: number) => Promise<ImageDetail>;
}>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const index = ref(props.initialIndex);
const item = computed(() => props.items[index.value]);
// 使用检索返回的原图地址，缩略图只用于底部导航。
const images = computed(() =>
  props.items.map((image) => ({
    name: image.name,
    src: image.framePath,
    original: image.framePath,
    thumbnail: image.url,
  })),
);
const detail = shallowRef<ImageDetail>();
const loading = ref(false);
const fileFields = [
  "frameName",
  "framePath",
  "resolution",
  "datasetName",
] as const;
const queryFields = ["queryText", "vectorSimilarity"] as const;

// 同一图片在不同检索记录中的词和门槛可能不同。
watch(
  [item, () => props.recordId],
  async ([current, record], _, onCleanup) => {
    let active = true;
    // 切图或关闭后丢弃迟到的响应及错误提示。
    onCleanup(() => {
      active = false;
    });
    detail.value = undefined;
    if (!current) return;
    loading.value = true;
    try {
      const result = await props.loadDetail(current.id, record);
      if (active) detail.value = result;
    } catch (error) {
      if (active)
        message.error(
          error instanceof Error ? error.message : t("scenarioSearch.error"),
        );
    } finally {
      if (active) loading.value = false;
    }
  },
  { immediate: true },
);
</script>
<template>
  <ImagePreviewOverlay
    visible
    :index="initialIndex"
    :data="images"
    @change="index = $event"
    @update:visible="emit('close')"
  >
    <template #right>
      <section class="search-image-detail flex-column">
        <header class="sid-header flex items-center justify-between pd-20">
          <strong class="font-lg">{{
            t("scenarioSearch.detail.title")
          }}</strong>
          <span class="sid-count font-xs"
            >{{ offset + index + 1 }} / {{ total }}</span
          >
        </header>
        <div class="sid-body pd-20" :aria-busy="loading">
          <a-skeleton v-if="loading" active />
          <template v-else>
            <h3 class="font-md">{{ t("scenarioSearch.detail.file") }}</h3>
            <dl>
              <template v-for="key in fileFields" :key="key">
                <dt>{{ t("scenarioSearch.detail." + key) }}</dt>
                <dd>{{ detail?.[key] || DEFAULT_EMPTY_TEXT }}</dd>
              </template>
              <template v-for="key in queryFields" :key="key">
                <dt>{{ t("scenarioSearch.detail." + key) }}</dt>
                <dd>{{ detail?.[key] ?? DEFAULT_EMPTY_TEXT }}</dd>
              </template>
              <dt>{{ t("scenarioSearch.settings.similarity") }}</dt>
              <dd>{{ item?.score ?? DEFAULT_EMPTY_TEXT }}</dd>
            </dl>
          </template>
        </div>
      </section>
    </template>
  </ImagePreviewOverlay>
</template>
<style scoped>
.search-image-detail {
  height: 100%;
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
.sid-header {
  border-bottom: 1px solid var(--dm-border);
}
.sid-count {
  color: var(--dm-text-3);
}
.sid-body {
  overflow: auto;
  overflow-wrap: anywhere;
}
.sid-body dt {
  font-weight: 600;
}
.sid-body dd {
  margin: 6px 0 16px;
}
</style>
