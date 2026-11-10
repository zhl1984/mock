<script setup lang="ts">
import { computed } from "vue";
import { ReloadOutlined } from "@ant-design/icons-vue";
import {
  ROAD_TAG_KEYS,
  type TemporaryAnnotation,
} from "@/api/semantic-search/annotation";
import { detectionColors } from "../annotation-presentation";
import { useSearchText } from "../useText";
const props = defineProps<{
  entry?: TemporaryAnnotation;
  enabled?: boolean;
  selected?: string;
}>();
const emit = defineEmits<{ retry: []; select: [id: string] }>();
const { tr } = useSearchText();
const section = defineModel<"objects" | "caption" | "tags">("section", {
  default: "objects",
});
const rows = computed(
  () =>
    props.entry?.result?.objects.map((object) => ({
      ...object,
      style: { color: detectionColors[object.label] },
      scoreDisplay: object.score === null ? "--" : object.score.toFixed(2),
    })) ?? [],
);
const tags = computed(() =>
  ROAD_TAG_KEYS.map((key) => ({
    key,
    label: tr(`annotationTags.${key}`),
    value: props.entry?.result?.tags[key] ?? "--",
  })),
);
// Only the selected section reports its error; successful sections remain readable during retry.
const sectionError = computed(
  () => props.entry?.result?.sectionErrors?.[section.value],
);
const retryDisabled = computed(
  () =>
    !props.enabled ||
    props.entry?.status === "running" ||
    props.entry?.status === "waiting",
);
const stateText = computed(() =>
  !props.enabled
    ? tr("annotationDisabled")
    : props.entry?.status === "running"
      ? tr("annotationRunning")
      : tr("annotationWaiting"),
);
</script>
<template>
  <section class="image-annotation-panel">
    <div
      v-if="entry?.status === 'failed' && !entry.result"
      class="iap-status flex-column gap-8"
      role="alert"
    >
      <span>{{ entry.error }}</span
      ><a-button size="small" :disabled="!enabled" @click="emit('retry')"
        ><ReloadOutlined />{{ tr("annotationRetry") }}</a-button
      >
    </div>
    <a-tabs
      v-if="entry?.result"
      v-model:active-key="section"
      :destroy-inactive-tab-pane="true"
      class="iap-groups"
      size="small"
      :tab-bar-gutter="16"
    >
      <a-tab-pane key="objects" :tab="tr('objectDetection')">
        <div
          v-if="sectionError"
          class="iap-status flex-column gap-8"
          role="alert"
        >
          <span>{{ entry.error || sectionError }}</span>
          <a-button
            size="small"
            :disabled="retryDisabled"
            :loading="entry.status === 'running'"
            @click="emit('retry')"
            ><ReloadOutlined />{{ tr("annotationRetry") }}</a-button
          >
        </div>

        <div v-if="!sectionError" class="flex-between items-center m-b-12">
          <span class="iap-muted font-sm">{{ rows.length }} bbox</span
          ><span class="iap-muted font-xs">{{ tr("modelSelfScore") }}</span>
        </div>
        <a-empty
          v-if="!sectionError && !rows.length"
          :image="undefined"
          :description="tr('noDetectedObjects')"
        />
        <button
          v-for="row in rows"
          :key="row.id"
          class="iap-object items-center gap-8 pd-8"
          type="button"
          :class="{ 'iap-object--selected': selected === row.id }"
          :aria-pressed="selected === row.id"
          @click="emit('select', row.id)"
        >
          <span class="iap-dot" :style="row.style" /><span class="flex-1">{{
            row.label
          }}</span
          ><span class="iap-muted">{{ row.scoreDisplay }}</span>
        </button>
      </a-tab-pane>
      <a-tab-pane key="caption" :tab="tr('imageCaption')">
        <div
          v-if="sectionError"
          class="iap-status flex-column gap-8"
          role="alert"
        >
          <span>{{ entry.error || sectionError }}</span>
          <a-button
            size="small"
            :disabled="retryDisabled"
            :loading="entry.status === 'running'"
            @click="emit('retry')"
            ><ReloadOutlined />{{ tr("annotationRetry") }}</a-button
          >
        </div>
        <p v-if="!sectionError" class="iap-description m-0">
          {{ entry.result.caption }}
        </p>
      </a-tab-pane>
      <a-tab-pane key="tags" :tab="tr('structuredTags')">
        <div
          v-if="sectionError"
          class="iap-status flex-column gap-8"
          role="alert"
        >
          <span>{{ entry.error || sectionError }}</span>
          <a-button
            size="small"
            :disabled="retryDisabled"
            :loading="entry.status === 'running'"
            @click="emit('retry')"
            ><ReloadOutlined />{{ tr("annotationRetry") }}</a-button
          >
        </div>

        <div v-if="!sectionError" class="iap-muted font-sm m-b-12">
          18 {{ tr("annotationItems") }}
        </div>
        <dl v-if="!sectionError" class="flex-column gap-12 m-0">
          <div v-for="tag in tags" :key="tag.key" class="flex-column gap-4">
            <dt class="font-bold">{{ tag.label }}</dt>
            <dd class="iap-description m-0">{{ tag.value }}</dd>
          </div>
        </dl>
      </a-tab-pane>
    </a-tabs>
    <div
      v-else-if="entry?.status !== 'failed'"
      role="status"
      class="iap-status items-center gap-8"
    >
      <a-spin
        v-if="enabled && entry?.status === 'running'"
        size="small"
      /><span>{{ stateText }}</span>
    </div>
  </section>
</template>
<style scoped>
.image-annotation-panel {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.iap-groups {
  flex: 1;
  min-height: 0;
}
.iap-groups > :deep(.ant-tabs-nav) {
  flex-shrink: 0;
  margin-bottom: 16px;
}
.iap-groups > :deep(.ant-tabs-content-holder) {
  min-height: 0;
  overflow: auto;
}
.iap-status {
  padding: 16px 0;
  color: var(--dm-text-3);
  overflow-wrap: anywhere;
  flex: 1;
  justify-content: center;
}
.iap-object {
  width: 100%;
  border: 0;
  background: transparent;
  color: var(--dm-text);
  text-align: left;
  cursor: pointer;
}
.iap-object:hover,
.iap-object--selected {
  background: var(--dm-primary-bg);
}
.iap-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}
.iap-muted,
.iap-score-label {
  color: var(--dm-text-3);
}
.iap-score-label {
  text-align: right;
  padding: 0 8px 4px;
}
.iap-description {
  line-height: 1.7;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
