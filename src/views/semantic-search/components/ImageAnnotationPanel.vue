<script setup lang="ts">
import { computed } from "vue";
import { ReloadOutlined } from "@ant-design/icons-vue";
import {
  ROAD_TAG_KEYS,
  type AnnotationSection,
  type TemporaryAnnotation,
} from "@/api/semantic-search/annotation";
import {
  detectionColors,
  getAnnotationTagDisplay,
} from "../annotation-presentation";
import { useSearchText } from "../useText";
const props = defineProps<{
  entry?: TemporaryAnnotation;
  enabled?: boolean;
  selected?: string;
}>();
const emit = defineEmits<{ retry: []; select: [id: string] }>();
const { tr } = useSearchText();
const rows = computed(
  () =>
    props.entry?.result?.objects.map((object) => ({
      ...object,
      style: { color: detectionColors[object.label] },
      scoreDisplay: object.score === null ? "--" : object.score.toFixed(2),
    })) ?? [],
);
// 保留末尾两项描述的顺序；所有非枚举项根据字段类型独占整行。
const tagOrder = [
  ...ROAD_TAG_KEYS.filter(
    (key) => key !== "drivableArea" && key !== "sceneDescription",
  ),
  "drivableArea",
  "sceneDescription",
] as const;
const tags = computed(() =>
  tagOrder.map((key) => {
    const display = getAnnotationTagDisplay(
      key,
      props.entry?.result?.tags[key],
    );
    return {
      key,
      label: tr(`annotationTags.${key}`),
      ...display,
    };
  }),
);
// 每张卡片独立显示异常；重试期间保留其他已成功内容。
const cards = computed(() =>
  (
    [
      { key: "caption", label: tr("imageCaption") },
      { key: "tags", label: tr("structuredTags") },
      { key: "objects", label: tr("objectDetection") },
    ] satisfies { key: AnnotationSection; label: string }[]
  ).map((card) => ({
    ...card,
    error: props.entry?.result?.sectionErrors?.[card.key]
      ? props.entry.error || props.entry.result.sectionErrors[card.key]
      : !props.entry?.result && props.entry?.status === "failed"
        ? props.entry.error
        : undefined,
  })),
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
  <section class="image-annotation-panel flex-column gap-16">
    <a-card
      v-for="card in cards"
      :key="card.key"
      :data-annotation-section="card.key"
      class="iap-card"
      :bordered="false"
      size="small"
      role="region"
      :aria-label="card.label"
    >
      <template #title
        ><h3 class="iap-card-title font-base font-bold m-0">
          {{ card.label }}
        </h3></template
      >
      <div v-if="card.error" class="iap-status flex-column gap-8" role="alert">
        <span>{{ card.error }}</span>
        <a-button
          size="small"
          :disabled="retryDisabled"
          :loading="entry?.status === 'running'"
          @click="emit('retry')"
          ><ReloadOutlined />{{ tr("annotationRetry") }}</a-button
        >
      </div>
      <div
        v-else-if="!entry?.result"
        role="status"
        class="iap-status items-center gap-8"
      >
        <a-spin
          v-if="enabled && entry?.status === 'running'"
          size="small"
        /><span>{{ stateText }}</span>
      </div>
      <p v-else-if="card.key === 'caption'" class="iap-description font-xs m-0">
        {{ entry.result.caption }}
      </p>
      <dl v-else-if="card.key === 'tags'" class="iap-tags m-0">
        <div
          v-for="tag in tags"
          :key="tag.key"
          class="iap-tag-field gap-8"
          :class="{ 'iap-tag-field--narrative': tag.narrative }"
        >
          <dt class="iap-muted font-xs">{{ tag.label }}</dt>
          <dd v-if="tag.narrative" class="iap-description font-xs m-0">
            {{ tag.text }}
          </dd>
          <dd
            v-else
            class="iap-tag-values flex items-center flex-wrap gap-4 m-0"
          >
            <a-tag
              v-for="value in tag.values"
              :key="value"
              class="iap-tag m-0"
              >{{ value }}</a-tag
            >
          </dd>
        </div>
      </dl>
      <template v-else>
        <div class="flex-between items-center m-b-12">
          <span class="iap-muted font-xs">{{ rows.length }} bbox</span
          ><span class="iap-muted font-xs">{{ tr("modelSelfScore") }}</span>
        </div>
        <a-empty
          v-if="!rows.length"
          :image="undefined"
          :description="tr('noDetectedObjects')"
        />
        <button
          v-for="row in rows"
          :key="row.id"
          class="iap-object font-xs items-center gap-8 pd-8"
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
      </template>
    </a-card>
  </section>
</template>
<style scoped>
.iap-card {
  background: var(--dm-fill-3);
}
.iap-card :deep(.ant-card-head) {
  padding: 0 16px;
  border-bottom: 0;
}
.iap-card :deep(.ant-card-body) {
  padding: 4px 16px 16px;
}
.iap-tags {
  display: grid;
  grid-template-columns: repeat(2, minmax(152px, 1fr));
  gap: 16px;
  overflow-x: auto;
}
/* 每项保留独立行容器，统一标题宽度，避免长内容改变其他标签的网格位置。 */
.iap-tag-field {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  align-items: center;
  min-width: 0;
}
.iap-tag-field > dt {
  margin: 0;
  white-space: nowrap;
  text-align: right;
  line-height: 1.7;
}
.iap-tag-field > dd {
  min-width: 0;
  text-align: left;
}
.iap-tag-values {
  min-width: 0;
}
/* 非枚举一项占满一行，标题与右侧描述顶端对齐，后续行不会与其交叉。 */
.iap-tag-field--narrative {
  grid-column: 1 / -1;
  align-items: start;
}
.iap-tag {
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
  background: var(--dm-bg-container);
}
.iap-status {
  color: var(--dm-text-3);
  overflow-wrap: anywhere;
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
.iap-muted {
  color: var(--dm-text-3);
}
.iap-description {
  line-height: 1.7;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
