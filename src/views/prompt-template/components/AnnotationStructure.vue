<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type {
  AnnotationOption,
  AnnotationStructureModel,
} from "@/api/prompt-template";

const props = defineProps<{ structure?: AnnotationStructureModel }>();
const { t } = useI18n();
/** 对象选项展示 label，基础值保留原始文本和数值零。 */
function optionLabel(option: AnnotationOption) {
  return typeof option === "object" ? option.label : option;
}
// 选择属于展示组件，不写回 API 数据；所有标签共用一个属性选择。
const selected = ref<{ labelId: string; propertyId: string }>();
const groups = computed(
  () =>
    props.structure?.labels.map((label) => ({
      ...label,
      properties: label.properties.map((property) => ({
        ...property,
        selected:
          selected.value?.labelId === label.id &&
          selected.value.propertyId === property.id,
      })),
      active: label.properties.find(
        (property) =>
          selected.value?.labelId === label.id &&
          property.id === selected.value.propertyId,
      ),
    })) ?? [],
);
/** 用户点击后仅切换对应标签的枚举详情，同时清除其他标签的选中状态。 */
function handleSelect(labelId: string, propertyId: string) {
  selected.value = { labelId, propertyId };
}
// 新一轮 AI 结果或切换记录后不沿用旧结构的选择。
watch(
  () => props.structure,
  () => {
    selected.value = undefined;
  },
);
</script>
<template>
  <section class="annotation-structure">
    <div class="as-header">
      <label class="as-heading">{{ t("promptTemplate.test.structure") }}</label>
    </div>
    <div class="as-body">
      <div v-for="group in groups" :key="group.id" class="as-group">
        <div class="as-name">{{ group.name }}</div>
        <div class="as-properties">
          <a-button
            v-for="property in group.properties"
            :key="property.id"
            size="small"
            class="as-property"
            :class="{ 'as-property--selected': property.selected }"
            :aria-pressed="property.selected"
            @click="handleSelect(group.id, property.id)"
            >{{ property.name }}</a-button
          >
        </div>
        <div v-if="group.active" class="as-detail">
          <div class="as-detail-header">
            <span>{{ group.active.name }}</span
            ><span class="as-type">{{
              t(`promptTemplate.structure.types.${group.active.type}`)
            }}</span>
          </div>
          <p class="as-description">{{ group.active.desc }}</p>
          <div v-if="group.active.type === 'emnu'" class="as-options">
            <a-tag
              v-for="(option, index) in group.active.options"
              :key="index"
              class="as-option"
              >{{ optionLabel(option) }}</a-tag
            >
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped>
.annotation-structure {
  width: 816px;
  flex: 0 0 816px;
  margin-bottom: 24px;
}
.as-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 8px;
  line-height: 22px;
}
.as-heading,
.as-name {
  font-weight: 600;
}
.as-format,
.as-type {
  color: var(--dm-text-3);
}
.as-body {
  height: 520px;
  box-sizing: border-box;
  overflow: auto;
  padding: 14px;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
}
.as-group + .as-group {
  margin-top: 24px;
}
.as-name {
  margin-bottom: 12px;
  overflow-wrap: anywhere;
}
.as-properties {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.as-property {
  flex: 0 0 184px;
  border-radius: 20px;
}
.as-property--selected {
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
  border-color: var(--dm-primary);
}
.as-detail {
  margin-top: 12px;
  padding: 12px;
  border: 1px solid var(--dm-border);
  border-radius: 4px;
}
.as-detail-header {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.as-value {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.as-value + .as-value {
  margin-top: 8px;
}
.as-description {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.as-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.as-option {
  margin-inline-end: 0;
}
</style>
