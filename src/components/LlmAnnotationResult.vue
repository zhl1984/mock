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
    /** card 变体用于数据集图片详情，样式对齐场景检索大模型标注卡片。 */
    variant?: "workbench" | "card";
    /** template 模式用于标签模板标注：全局标签 -> 标签组 -> 选中对象属性。 */
    mode?: "default" | "template";
  }>(),
  {
    selectedObjectId: undefined,
    showCaption: true,
    showTags: true,
    showObjects: true,
    variant: "workbench",
    mode: "default",
  },
);
const emit = defineEmits<{ selectObject: [id: string] }>();
const { t, te } = useI18n();
const result = computed(() => props.result);
const isCardVariant = computed(() => props.variant === "card");
const isTemplateMode = computed(() => props.mode === "template");
const narrativeKeys = [
  "riskFactors",
  "uncertainty",
  "drivableArea",
  "sceneDescription",
];

/** 判断结构化标签是否为长文本叙述字段，使其独占整行展示而不挤压两列胶囊网格。 */
function isNarrativeTag(key: string, value: unknown, text: string): boolean {
  if (narrativeKeys.includes(key) || typeof value === "object") return true;
  return /(说明|备注|描述|因素)$/.test(key) || text.length > 24;
}

/** 将键值对规范化为两列胶囊与底部叙述行结构，供整图标签和对象属性复用。 */
function toTagRows(source: Record<string, unknown>) {
  return Object.entries(source)
    .map(([key, value]) => {
      const text = typeof value === "string" ? value : JSON.stringify(value);
      return {
        key,
        label: te("semanticSearch.annotationTags." + key)
          ? t("semanticSearch.annotationTags." + key)
          : key,
        text,
        narrative: isNarrativeTag(key, value, text),
      };
    })
    .sort((a, b) => {
      if (a.narrative !== b.narrative) return a.narrative ? 1 : -1;
      const ai = narrativeKeys.indexOf(a.key);
      const bi = narrativeKeys.indexOf(b.key);
      return (ai < 0 ? -1 : ai) - (bi < 0 ? -1 : bi);
    });
}

/** 已知业务字段用中文标签，任意JSON字段保留原名和完整值；叙述项排在两列胶囊下方。 */
const tagRows = computed(() => toTagRows(result.value.tags));
/** 自评分保留null，不补造模型概率；颜色与现有目标检测面板一致。 */
const objectRows = computed(() =>
  result.value.objects.map((object) => ({
    ...object,
    scoreDisplay: object.score === null ? "—" : object.score.toFixed(2),
    color: getImageAnnotationLabelColor(object.label),
  })),
);
/** 标签模板模式下默认高亮首个标签对象，点击后切换为对应选中对象。 */
const activeTemplateObject = computed(
  () =>
    objectRows.value.find((item) => item.id === props.selectedObjectId) ??
    objectRows.value[0],
);
const activeTemplateObjectId = computed(() => activeTemplateObject.value?.id);
/** 当前选中标签对象的属性键值对，供「属性」卡片联动展示。 */
const templateAttributeRows = computed(() => {
  const attrs = activeTemplateObject.value?.attributes;
  return attrs && typeof attrs === "object" ? toTagRows(attrs) : [];
});
</script>

<template>
  <div
    class="llm-annotation-result flex-column gap-16"
    :class="
      isCardVariant ? 'llm-annotation-result--card font-xs' : 'pd-12 font-base'
    "
  >
    <template v-if="isTemplateMode">
      <ACard v-if="showCaption" class="lrd-card" :bordered="false" size="small">
        <template #title
          ><h3 class="font-base font-bold m-0">
            {{ t("llmImageResults.globalTags") }}
          </h3></template
        >
        <p class="lrd-description m-0">{{ result.caption || "—" }}</p>
      </ACard>
      <ACard v-if="showObjects" class="lrd-card" :bordered="false" size="small">
        <template #title
          ><h3 class="font-base font-bold m-0">
            {{ t("llmImageResults.labelGroup") }}
          </h3></template
        >
        <p v-if="!objectRows.length" class="lrd-description m-0">
          {{ t("llmImageResults.noObjects") }}
        </p>
        <button
          v-for="object in objectRows"
          :key="object.id"
          type="button"
          class="lrd-object flex items-center gap-8 pd-8"
          :aria-pressed="activeTemplateObjectId === object.id"
          :aria-label="
            t('llmImageResults.selectObject', { label: object.label })
          "
          @click="emit('selectObject', object.id)"
        >
          <span class="lrd-dot" :style="{ background: object.color }" /><span
            class="flex-1"
            >{{ object.label }}</span
          >
        </button>
      </ACard>
      <ACard v-if="showObjects" class="lrd-card" :bordered="false" size="small">
        <template #title
          ><h3 class="font-base font-bold m-0">
            {{ t("llmImageResults.objectAttributes") }}
          </h3></template
        >
        <dl v-if="templateAttributeRows.length" class="lrd-tags m-0">
          <div
            v-for="attr in templateAttributeRows"
            :key="attr.key"
            class="lrd-tag-field gap-8"
            :class="{ 'lrd-tag-field--narrative': attr.narrative }"
          >
            <dt>{{ attr.label }}</dt>
            <dd v-if="attr.narrative" class="lrd-description m-0">
              {{ attr.text }}
            </dd>
            <dd
              v-else
              class="lrd-tag-values flex items-center flex-wrap gap-4 m-0"
            >
              <ATag class="lrd-pill m-0">{{ attr.text }}</ATag>
            </dd>
          </div>
        </dl>
        <p v-else class="lrd-muted m-0">
          {{ t("llmImageResults.noAttributes") }}
        </p>
      </ACard>
    </template>
    <template v-else>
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
              <dd
                v-else
                class="lrd-tag-values flex items-center flex-wrap gap-4 m-0"
              >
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
          :aria-label="
            t('llmImageResults.selectObject', { label: object.label })
          "
          @click="emit('selectObject', object.id)"
        >
          <span class="lrd-dot" :style="{ background: object.color }" /><span
            class="flex-1"
            >{{ object.label }}</span
          ><span class="lrd-muted">{{ object.scoreDisplay }}</span>
        </button>
        <slot name="object-editor" />
      </ACard>
    </template>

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
/* 数据集图片详情 card 变体：完整对齐场景检索 ImageAnnotationPanel 的灰底圆角卡片与两列右对齐标签。 */
.llm-annotation-result--card .lrd-card {
  border-bottom: 0;
  border-radius: var(--ant-border-radius-lg, 8px);
  background: var(--dm-fill-3);
}
.llm-annotation-result--card .lrd-card :deep(.ant-card-head) {
  padding: 0 16px;
  border-bottom: 0;
}
.llm-annotation-result--card .lrd-card :deep(.ant-card-body) {
  padding: 4px 16px 16px;
}
.llm-annotation-result--card .lrd-description {
  line-height: 1.7;
}
.llm-annotation-result--card .lrd-tags {
  grid-template-columns: repeat(2, minmax(152px, 1fr));
  gap: 14px 16px;
  overflow-x: auto;
}
.llm-annotation-result--card .lrd-tag-field {
  grid-template-columns: 84px minmax(0, 1fr);
  align-items: center;
}
.llm-annotation-result--card .lrd-tag-field > dt {
  margin: 0;
  white-space: nowrap;
  text-align: right;
  line-height: 1.7;
  color: var(--dm-text-3);
}
.llm-annotation-result--card .lrd-tag-field > dd {
  min-width: 0;
  text-align: left;
}
.llm-annotation-result--card .lrd-tag-values {
  min-width: 0;
}
.llm-annotation-result--card .lrd-tag-field--narrative {
  grid-column: 1 / -1;
  grid-template-columns: 84px minmax(0, 1fr);
  align-items: start;
}
.llm-annotation-result--card .lrd-pill {
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border-2);
  border-radius: var(--ant-border-radius-sm, 4px);
}
.llm-annotation-result--card .lrd-object {
  min-height: 32px;
  margin-bottom: 2px;
  border: 0;
  background: transparent;
}
.llm-annotation-result--card .lrd-object:hover,
.llm-annotation-result--card .lrd-object[aria-pressed="true"] {
  background: var(--dm-primary-bg);
}
</style>
