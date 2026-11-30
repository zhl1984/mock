<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { Card as ACard, Tag as ATag } from "ant-design-vue";
import { getImageAnnotationLabelColor } from "./annotation/labelColors";
import type { LlmSampleResult } from "@/api/llm-image-project/types";

/** 直接复用现有2D结果视图；只消费已保存值，不生成或推断标注内容。 */
const props = withDefaults(
  defineProps<{
    result: Pick<LlmSampleResult, "caption" | "tags" | "objects">;
    selectedObjectId?: string;
    showCaption?: boolean;
    showTags?: boolean;
    showObjects?: boolean;
  }>(),
  {
    selectedObjectId: undefined,
    showCaption: true,
    showTags: true,
    showObjects: true,
  },
);
const emit = defineEmits<{ selectObject: [id: string] }>();
const { t, te } = useI18n();
const result = computed(() => props.result);
const narrativeKeys = [
  "riskFactors",
  "uncertainty",
  "drivableArea",
  "sceneDescription",
];
/** 已知业务字段用中文标签，任意JSON字段保留原名和完整值。 */
const tagRows = computed(() =>
  Object.entries(result.value.tags)
    .sort(([a], [b]) => {
      const ai = narrativeKeys.indexOf(a),
        bi = narrativeKeys.indexOf(b);
      return (ai < 0 ? -1 : ai) - (bi < 0 ? -1 : bi);
    })
    .map(([key, value]) => ({
      key,
      label: te("semanticSearch.annotationTags." + key)
        ? t("semanticSearch.annotationTags." + key)
        : key,
      text: typeof value === "string" ? value : JSON.stringify(value),
      narrative: narrativeKeys.includes(key) || typeof value === "object",
    })),
);
/** 自评分保留null，不补造模型概率；颜色与现有目标检测面板一致。 */
const objectRows = computed(() =>
  result.value.objects.map((object) => ({
    ...object,
    scoreDisplay: object.score === null ? "—" : object.score.toFixed(2),
    color: getImageAnnotationLabelColor(object.label),
  })),
);
</script>

<template>
  <div class="llm-annotation-result flex-column gap-16 pd-12 font-base">
    <ACard v-if="showCaption" class="lrd-card" :bordered="false" size="small">
      <template #title
        ><h3 class="font-base font-bold m-0">
          {{ t("llmImageWorkbench.caption") }}
        </h3></template
      >
      <slot name="caption"
        ><p class="lrd-description m-0">{{ result.caption || "—" }}</p></slot
      >
    </ACard>
    <ACard v-if="showTags" class="lrd-card" :bordered="false" size="small">
      <template #title
        ><h3 class="font-base font-bold m-0">
          {{ t("semanticSearch.structuredTags") }}
        </h3></template
      >
      <dl class="lrd-tags m-0">
        <div
          v-for="tag in tagRows"
          :key="tag.key"
          class="lrd-tag-field gap-8"
          :class="{ 'lrd-tag-field--narrative': tag.narrative }"
        >
          <dt>{{ tag.label }}</dt>
          <slot name="tag" :tag="tag">
            <dd v-if="tag.narrative" class="lrd-description m-0">
              {{ tag.text }}
            </dd>
            <dd v-else class="m-0">
              <ATag class="lrd-pill m-0">{{ tag.text }}</ATag>
            </dd>
          </slot>
        </div>
      </dl>
    </ACard>
    <ACard v-if="showObjects" class="lrd-card" :bordered="false" size="small">
      <template #title
        ><h3 class="font-base font-bold m-0">
          {{ t("semanticSearch.objectDetection") }}
        </h3></template
      >
      <div class="flex-between items-center m-b-12 lrd-muted">
        <span>{{ objectRows.length }} bbox</span
        ><span>{{ t("semanticSearch.modelSelfScore") }}</span>
      </div>
      <p v-if="!objectRows.length" class="lrd-description m-0">
        {{ t("semanticSearch.noDetectedObjects") }}
      </p>
      <button
        v-for="object in objectRows"
        :key="object.id"
        type="button"
        class="lrd-object flex items-center gap-8 pd-8"
        :aria-pressed="selectedObjectId === object.id"
        :aria-label="t('llmImageResults.selectObject', { label: object.label })"
        @click="emit('selectObject', object.id)"
      >
        <span class="lrd-dot" :style="{ background: object.color }" /><span
          class="flex-1"
          >{{ object.label }}</span
        ><span class="lrd-muted">{{ object.scoreDisplay }}</span>
      </button>
      <slot name="object-editor" />
    </ACard>

    <slot />
  </div>
</template>

<style scoped>
.llm-annotation-result {
  color: var(--iaw-text, var(--dm-text));
  --lrd-background: var(--iaw-card-bg, var(--dm-bg-container));
  --lrd-border: var(--iaw-card-border, var(--dm-border-2));
  --lrd-control-border: var(--iaw-control-border, var(--dm-border));
  --lrd-selected-text: var(--iaw-text-hover, var(--dm-primary));
  --lrd-foreground: var(--iaw-text, var(--dm-text));
  --lrd-muted: var(--iaw-text-muted, var(--dm-text-3));
  --lrd-pill: var(--iaw-card-bg, var(--dm-bg-container));
}
/* 与现有对象列表共用面板底色和分隔线，避免在浅色面板内嵌深色卡片。 */
.lrd-card {
  border-bottom: 1px solid var(--lrd-border);
  border-radius: 0;
  box-shadow: none;
  background: var(--lrd-background);
  color: var(--lrd-foreground);
}
.lrd-card :deep(.ant-card-head) {
  min-height: 40px;
  border-bottom: 0;
  color: inherit;
}
.lrd-card :deep(.ant-card-body) {
  padding-top: 4px;
}
.lrd-description {
  line-height: 1.8;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.lrd-tags {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.lrd-tag-field {
  display: grid;
  grid-template-columns: 1fr;
  align-items: start;
  min-width: 0;
}
.lrd-tag-field dt {
  color: var(--lrd-muted);
}
.lrd-tag-field--narrative {
  grid-column: 1 / -1;
  grid-template-columns: 92px minmax(0, 1fr);
}
.lrd-pill {
  max-width: 100%;
  white-space: normal;
  border: 1px solid var(--lrd-control-border);
  border-radius: 3px;
  background: var(--lrd-pill);
  color: inherit;
}
.lrd-muted {
  color: var(--lrd-muted);
}
.lrd-object {
  width: 100%;
  text-align: left;
  min-height: 36px;
  margin-bottom: 5px;
  border: 1px solid var(--lrd-control-border);
  border-radius: 3px;
  background: var(--lrd-background);
  color: inherit;
  cursor: pointer;
}
.lrd-object:hover {
  border-color: var(--dm-primary);
}
.lrd-object[aria-pressed="true"] {
  border-color: var(--dm-primary);
  background: var(--dm-primary-bg);
  color: var(--lrd-selected-text);
}
.lrd-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
</style>
