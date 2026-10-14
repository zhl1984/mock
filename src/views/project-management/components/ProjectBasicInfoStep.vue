<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import ProjectTypeIcon from "@/components/icons/ProjectTypeIcon.vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import type {
  ProjectBasicInfoForm,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";
import {
  PROJECT_TYPE_CATEGORIES,
  PROJECT_TYPE_CATEGORY_ICONS,
  type ProjectTypeCategoryKey,
  type ProjectTypeOption,
} from "../project-type-options";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectBasicInfoForm;
  draft: import("../types").ProjectFormDraft;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive({ ...props.modelValue });
const sceneTypeOptions = [
  "自动驾驶",
  "医学影像",
  "具身智能",
  "智能制造",
  "集成电路",
  "生命科学",
  "遥感测绘",
  "轨道交通",
  "低空经济",
];
const projectTypeCategories = PROJECT_TYPE_CATEGORIES;
const activeCategory = computed(
  () =>
    projectTypeCategories.find(
      (category) => category.value === form.projectTypeCategory,
    ) ?? projectTypeCategories[0],
);
const projectTypeOptions = computed(() => activeCategory.value.options);

watch(
  () => props.modelValue,
  (value) => Object.assign(form, value),
  { deep: true },
);

const rules: Record<string, Rule[]> = {
  projectName: [
    {
      required: true,
      whitespace: true,
      message: t("projectManagement.modal.basic.nameRequired"),
    },
  ],
  sceneType: [
    {
      required: true,
      message: t("projectManagement.createPage.sceneTypeRequired"),
    },
  ],
  dateRange: [
    {
      required: true,
      type: "array",
      len: 2,
      message: t("projectManagement.createPage.dateRangeRequired"),
    },
  ],
  projectType: [
    {
      required: true,
      message: t("projectManagement.createPage.projectTypeRequired"),
    },
  ],
};

async function validate(): Promise<void> {
  await formRef.value?.validate();
}

function getForm(): ProjectBasicInfoForm {
  return { ...form };
}

function handleProjectTypeCategoryChange(category: ProjectTypeCategoryKey) {
  form.projectTypeCategory = category;
  form.projectType = undefined;
  formRef.value?.clearValidate("projectType");
}

function handleProjectTypeChange(option: ProjectTypeOption) {
  form.projectType = option.value;
  formRef.value?.clearValidate("projectType");
}

defineExpose<ProjectStepExpose<ProjectBasicInfoForm>>({ validate, getForm });
</script>

<template>
  <a-form
    ref="formRef"
    :model="form"
    :rules="rules"
    layout="vertical"
    :disabled="mode === 'view'"
  >
    <div class="pc-field-row flex flex-wrap gap-16">
      <a-form-item
        :label="t('projectManagement.modal.basic.name')"
        name="projectName"
        required
      >
        <a-input
          v-model:value="form.projectName"
          :placeholder="t('projectManagement.modal.basic.namePlaceholder')"
        />
      </a-form-item>

      <a-form-item
        :label="t('projectManagement.createPage.sceneType')"
        name="sceneType"
        required
      >
        <a-select
          v-model:value="form.sceneType"
          class="scene-type-select"
          :placeholder="t('projectManagement.createPage.sceneTypePlaceholder')"
        >
          <a-select-option
            v-for="option in sceneTypeOptions"
            :key="option"
            :value="option"
          >
            {{ option }}
          </a-select-option>
        </a-select>
      </a-form-item>
    </div>

    <a-form-item
      class="project-type-form-item"
      :label="t('projectManagement.createPage.projectType')"
      name="projectType"
      required
    >
      <div class="project-type-selector">
        <div class="project-type-tabs" role="tablist">
          <button
            v-for="category in projectTypeCategories"
            :key="category.value"
            type="button"
            role="tab"
            class="project-type-tab"
            :class="{
              'is-active': form.projectTypeCategory === category.value,
            }"
            :aria-selected="form.projectTypeCategory === category.value"
            @click="handleProjectTypeCategoryChange(category.value)"
          >
            {{ category.label }}
          </button>
        </div>
        <div class="project-type-options-panel is-fixed-height">
          <div class="project-type-card-grid">
            <button
              v-for="option in projectTypeOptions"
              :key="option.value"
              type="button"
              class="project-type-card"
              :class="{ 'is-selected': form.projectType === option.value }"
              @click="handleProjectTypeChange(option)"
            >
              <span class="project-type-card__title">
                <span class="project-type-card__mark">
                  <ProjectTypeIcon :type="option.value" />
                  <!-- <component
                    :is="PROJECT_TYPE_CATEGORY_ICONS[form.projectTypeCategory]"
                  /> -->
                </span>
                {{ option.label }}
              </span>
              <span
                class="project-type-card__description"
                :title="option.description"
                >{{ option.description }}</span
              >
            </button>
          </div>
        </div>
      </div>
    </a-form-item>

    <div class="pc-field-row flex flex-wrap gap-16">
      <a-form-item
        :label="t('projectManagement.createPage.dateRange')"
        name="dateRange"
        required
      >
        <a-range-picker
          v-model:value="form.dateRange"
          value-format="YYYY-MM-DD"
          format="YYYY-MM-DD"
          :show-time="false"
          class="basic-info-full"
          :placeholder="[
            t('projectManagement.createPage.startDatePlaceholder'),
            t('projectManagement.createPage.endDatePlaceholder'),
          ]"
        />
      </a-form-item>
    </div>

    <div class="pc-field-row flex flex-wrap gap-16">
      <a-form-item
        :label="t('projectManagement.createPage.description')"
        name="projectDesc"
      >
        <a-textarea
          v-model:value="form.projectDesc"
          class="app-description-textarea"
          :rows="1"
          :placeholder="
            t('projectManagement.createPage.descriptionPlaceholder')
          "
        />
      </a-form-item>
    </div>
  </a-form>
</template>

<style scoped>
.basic-info-full {
  width: 100%;
}
.project-type-selector {
  width: 100%;
  margin-top: 16px;
}
.project-type-options-panel {
  box-sizing: border-box;
  height: 288px;
  min-height: 0;
  padding-top: 16px;
  overflow-y: auto;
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
  width: min(100%, 816px);
  display: grid;
  grid-template-columns: repeat(4, 192px);
  gap: 16px;
}
.project-type-card {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  height: 128px;
  min-height: 128px;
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
.project-type-card:hover,
.project-type-card.is-selected {
  border-color: transparent;
  background: #066bff;
  box-shadow: none;
  color: #fff;
}
.project-type-card__mark {
  display: grid;
  box-sizing: border-box;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  padding: 10px;
  place-items: center;
  border-radius: 5px;
  background: #eaf3ff;
  color: #066bff;
  font-size: 19px;
  transition: 0.18s;
}
.project-type-card__title {
  display: flex;
  height: 40px;
  flex-shrink: 0;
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
  display: block;
  min-height: 40px;
  flex-shrink: 0;
  margin: 10px 0 0;
  color: #69778c;
  font-size: 12px;
  line-height: 20px;
  text-align: left;
  transition: 0.18s;
}
.project-type-card:hover .project-type-card__mark,
.project-type-card.is-selected .project-type-card__mark {
  background: rgb(255 255 255 / 16%);
  color: #fff;
}
.project-type-card:hover .project-type-card__title,
.project-type-card.is-selected .project-type-card__title {
  color: #fff;
}
.project-type-card:hover .project-type-card__description,
.project-type-card.is-selected .project-type-card__description {
  color: rgb(255 255 255 / 82%);
}
@media (width <= 1200px) {
  .project-type-card-grid {
    width: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (width <= 640px) {
  .project-type-card-grid {
    grid-template-columns: 1fr;
  }
  .project-type-card {
    width: 100%;
  }
}
</style>
