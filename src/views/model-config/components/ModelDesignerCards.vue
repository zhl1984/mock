<script setup lang="ts">
import { computed, ref, watch } from "vue";
import ProjectTypeIcon from "@/components/icons/ProjectTypeIcon.vue";
import {
  PROJECT_TYPE_CATEGORIES,
  PROJECT_TYPE_CATEGORY_ICONS,
  type ProjectTypeCategoryKey,
} from "@/views/project-management/project-type-options";
import { CONNECT_MODEL_DESIGNER_OPTIONS } from "../designer-options";

const props = withDefaults(
  defineProps<{ disabled?: boolean; modelValue: string[] }>(),
  { disabled: false },
);
const emit = defineEmits<{
  (event: "update:modelValue", value: string[]): void;
}>();
const selectedDesigners = ref([...props.modelValue]);
const activeCategoryKey = ref<ProjectTypeCategoryKey>("image");
const designerCategories = PROJECT_TYPE_CATEGORIES;
// 模型 CT 保留原选择值，仅映射到标签模板的医学影像图形。
const designerIconTypes: Record<string, string> = {
  "image-2d": "image-2d",
  ct: "ct-medical-image",
  "point-cloud-3d": "point-cloud-3d",
  "embodied-ai": "embodied-ai",
};
const activeDesignerOptions = computed(() =>
  CONNECT_MODEL_DESIGNER_OPTIONS.filter(
    (option) => option.category === activeCategoryKey.value,
  ).map((option) => ({
    ...option,
    iconType: designerIconTypes[option.value],
  })),
);

watch(
  () => props.modelValue,
  (value) => {
    selectedDesigners.value = [...value];
  },
);

/** 切换设计器分类，已选择的其他分类设计器继续保留。 */
function handleCategoryChange(category: ProjectTypeCategoryKey): void {
  activeCategoryKey.value = category;
}

/** 切换设计器多选状态，并将完整选择集合同步给表单。 */
function toggleDesigner(value: string): void {
  if (props.disabled) return;
  const next = [...selectedDesigners.value];
  const index = next.indexOf(value);
  if (index >= 0) next.splice(index, 1);
  else next.push(value);
  selectedDesigners.value = next;
  emit("update:modelValue", next);
}
</script>

<template>
  <div class="project-type-selector designer-selector">
    <div class="project-type-tabs" role="tablist">
      <button
        v-for="category in designerCategories"
        :key="category.value"
        type="button"
        role="tab"
        class="project-type-tab"
        :class="{ 'is-active': activeCategoryKey === category.value }"
        :aria-selected="activeCategoryKey === category.value"
        :disabled="disabled"
        @click="handleCategoryChange(category.value)"
      >
        {{ category.label }}
      </button>
    </div>
    <div class="project-type-options-panel">
      <div class="project-type-card-grid designer-card-grid">
        <button
          v-for="option in activeDesignerOptions"
          :key="option.value"
          type="button"
          class="project-type-card designer-card"
          :class="{
            'is-selected': selectedDesigners.includes(option.value),
          }"
          :aria-pressed="selectedDesigners.includes(option.value)"
          :data-designer="option.value"
          :disabled="disabled"
          @click="toggleDesigner(option.value)"
        >
          <span class="project-type-card__title designer-card__title">
            <span class="project-type-card__mark designer-card__icon">
              <ProjectTypeIcon v-if="option.iconType" :type="option.iconType" />
              <component
                :is="PROJECT_TYPE_CATEGORY_ICONS[activeCategoryKey]"
                v-else
              />
            </span>
            <span class="designer-card__label">{{ option.label }}</span>
          </span>
          <span
            class="project-type-card__description designer-card__description"
            :title="option.description"
          >
            {{ option.description }}
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.project-type-selector {
  width: 100%;
  margin-top: 16px;
}
.project-type-options-panel {
  box-sizing: border-box;
  height: 164px;
  min-height: 0;
  padding-top: 16px;
  overflow-x: auto;
  overflow-y: hidden;
}
.project-type-tabs {
  display: flex;
  width: min(100%, 816px);
  overflow-x: auto;
  overflow-y: hidden;
  border-bottom: 1px solid var(--dm-border-2);
}
.project-type-tab {
  position: relative;
  height: 40px;
  min-width: 72px;
  flex: 1 0 72px;
  padding: 0 8px;
  border: 0;
  background: transparent;
  color: var(--dm-text-2);
  cursor: pointer;
  font-size: 14px;
  text-align: center;
  white-space: nowrap;
}
.project-type-tab:disabled {
  cursor: default;
}
.project-type-tab::after {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 2px;
  background: var(--dm-primary);
  content: "";
  opacity: 0;
}
.project-type-tab.is-active {
  color: var(--dm-primary);
}
.project-type-tab.is-active::after {
  opacity: 1;
}
.project-type-card-grid {
  display: grid;
  width: 816px;
  grid-template-columns: repeat(4, 192px);
  gap: 16px;
}
.project-type-card {
  display: flex;
  box-sizing: border-box;
  width: 100%;
  height: 148px;
  min-height: 148px;
  flex-direction: column;
  padding: 18px;
  border: 0;
  border-radius: 5px;
  background: var(--dm-bg-container);
  color: var(--dm-text);
  box-shadow: 0 2px 10px rgb(27 49 77 / 4%);
  cursor: pointer;
  text-align: left;
  transition:
    background-color 0.18s ease,
    box-shadow 0.18s ease;
}
.project-type-card:not(:disabled):hover,
.project-type-card.is-selected {
  border-color: transparent;
  background: #066bff;
  box-shadow: none;
  color: #fff;
}
.project-type-card:disabled {
  cursor: default;
}
.project-type-card__mark {
  display: grid;
  box-sizing: border-box;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  place-items: center;
  border-radius: 5px;
  background: #eaf3ff;
  color: #066bff;
  font-size: 19px;
  transition: 0.18s;
}
.project-type-card__title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  color: #20334f;
  font-size: 14px;
  font-weight: 600;
  text-align: left;
  transition: 0.18s;
}
.project-type-card__description {
  display: -webkit-box;
  overflow: hidden;
  margin: 10px 0 0;
  color: #69778c;
  font-size: 12px;
  line-height: 20px;
  text-align: left;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  transition: 0.18s;
}
.project-type-card:not(:disabled):hover .project-type-card__mark,
.project-type-card.is-selected .project-type-card__mark {
  background: rgb(255 255 255 / 16%);
  color: #fff;
}
.project-type-card:not(:disabled):hover .project-type-card__title,
.project-type-card.is-selected .project-type-card__title {
  color: #fff;
}
.project-type-card:not(:disabled):hover .project-type-card__description,
.project-type-card.is-selected .project-type-card__description {
  color: rgb(255 255 255 / 82%);
}
.designer-card__label {
  min-width: 0;
}
</style>
