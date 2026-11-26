<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import dayjs, { type Dayjs } from "dayjs";
import {
  getScenarioDesignListApi,
  type ScenarioDesign,
} from "@/api/scenario-design";
import ProjectTypeIcon from "@/components/icons/ProjectTypeIcon.vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import type {
  ProjectBasicInfoForm,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";
import {
  PROJECT_TYPE_CATEGORIES,
  type ProjectTypeCategoryKey,
  type ProjectTypeOption,
} from "../project-type-options";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectBasicInfoForm;
  draft: import("../types").ProjectFormDraft;
  editable?: boolean;
}>();
const emit = defineEmits<{
  (event: "update:modelValue", value: ProjectBasicInfoForm): void;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive({ ...props.modelValue });
const scenes = shallowRef<ScenarioDesign[]>([]);
const scenesLoading = ref(false);
const scenesLoadFailed = ref(false);
// 新建使用当前列表，详情仍读取名称快照，不能因场景删除或改名而空白。
const sceneTypeOptions = computed(() =>
  props.mode === "view"
    ? form.sceneType
      ? [{ value: form.sceneType, label: form.sceneType, key: "saved" }]
      : []
    : scenes.value.map((scene) => ({
        value: scene.name,
        label: scene.name,
        key: scene.id,
      })),
);
/** 与场景列表共用API；失败保留明确重试，空结果不恢复固定场景。 */
async function loadScenes(): Promise<void> {
  if (scenesLoading.value) return;
  scenesLoading.value = true;
  scenesLoadFailed.value = false;
  scenes.value = [];
  try {
    scenes.value = await getScenarioDesignListApi();
  } catch {
    scenesLoadFailed.value = true;
  } finally {
    scenesLoading.value = false;
  }
}
onMounted(() => {
  if (props.mode !== "view") void loadScenes();
});
const projectTypeCategories = PROJECT_TYPE_CATEGORIES;
const activeCategory = computed(
  () =>
    projectTypeCategories.find(
      (category) => category.value === form.projectTypeCategory,
    ) ?? projectTypeCategories[0],
);
/** 项目专属类型在当前入口扩展，不改变传统模板和模型设计器共用目录。 */
const projectTypeOptions = computed<ProjectTypeOption[]>(() => {
  if (activeCategory.value.value !== "large-model")
    return activeCategory.value.options;
  return [
    {
      value: "llm-image-annotation",
      label: t("llmImageProject.type"),
      description: t("llmImageProject.typeDescription"),
    },
    ...activeCategory.value.options,
  ];
});

watch(
  () => props.modelValue,
  (value) => Object.assign(form, value),
  { deep: true },
);

// 创建页后续分区依赖即时类型，不能等提交时才收集 getForm。
watch(form, () => emit("update:modelValue", { ...form }));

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
    {
      validator: async (_rule, value: ProjectBasicInfoForm["dateRange"]) => {
        // 空端点不能通过数组长度校验，且不允许倒序或无效日期。
        const [start, end] = value ?? [];
        if (
          !start ||
          !end ||
          !dayjs(start).isValid() ||
          !dayjs(end).isValid() ||
          start > end
        ) {
          throw new Error(t("projectManagement.detail.edit.dateRangeInvalid"));
        }
      },
    },
  ],
  projectType: [
    {
      required: true,
      message: t("projectManagement.createPage.projectTypeRequired"),
    },
  ],
};

/** 详情仅校验放开的日期，不要求补齐不可修改的历史字段。 */
async function validate(): Promise<void> {
  if (props.mode === "view") {
    await formRef.value?.validateFields(["dateRange"]);
  } else {
    if (scenesLoadFailed.value)
      throw new Error(t("scenarioConfig.feedback.listFailed"));
    await formRef.value?.validate();
  }
}

/** 返回当前基础信息快照，保持其他项目原提交协议。 */
function getForm(): ProjectBasicInfoForm {
  return { ...form };
}

/** 仅新建模式可切换类别，详情保留已保存类别及类型。 */
function handleProjectTypeCategoryChange(category: ProjectTypeCategoryKey) {
  if (props.mode === "view") return;
  form.projectTypeCategory = category;
  form.projectType = undefined;
  formRef.value?.clearValidate("projectType");
}

/** 原生类型卡片不受 Ant Form 禁用控制，需要单独阻断修改。 */
function handleProjectTypeChange(option: ProjectTypeOption) {
  if (props.mode === "view") return;
  form.projectType = option.value;
  formRef.value?.clearValidate("projectType");
}

/** 将业务表单中的日期区间适配为 RangePicker 所需的二元组或 undefined。 */
const pickerDateRange = computed<[string, string] | undefined>(() =>
  form.dateRange.length === 2 && form.dateRange[0] && form.dateRange[1]
    ? [form.dateRange[0], form.dateRange[1]]
    : undefined,
);

/** 同步日期区间选择结果，清空时还原为空数组以触发必填校验。 */
function handleDateRangeChange(
  value: [string, string] | [Dayjs, Dayjs] | null,
): void {
  if (!value) {
    form.dateRange = [];
    return;
  }
  const [start, end] = value;
  form.dateRange = [
    typeof start === "string" ? start : start.format("YYYY-MM-DD"),
    typeof end === "string" ? end : end.format("YYYY-MM-DD"),
  ];
}

defineExpose<ProjectStepExpose<ProjectBasicInfoForm>>({ validate, getForm });
</script>

<template>
  <a-form
    ref="formRef"
    :model="form"
    :rules="rules"
    layout="vertical"
    :disabled="mode === 'view' && !editable"
  >
    <div class="pc-field-row flex flex-wrap gap-16">
      <a-form-item
        :label="t('projectManagement.modal.basic.name')"
        name="projectName"
        required
      >
        <a-input
          v-model:value="form.projectName"
          :disabled="mode === 'view'"
          :placeholder="
            t(
              mode === 'view'
                ? 'projectManagement.modal.scene.detailEmpty'
                : 'projectManagement.modal.basic.namePlaceholder',
            )
          "
        />
      </a-form-item>

      <a-form-item
        :label="t('projectManagement.createPage.sceneType')"
        name="sceneType"
        required
      >
        <a-select
          v-model:value="form.sceneType"
          :disabled="mode === 'view' || scenesLoading || scenesLoadFailed"
          :loading="scenesLoading"
          :options="sceneTypeOptions"
          class="scene-type-select"
          :placeholder="
            t(
              mode === 'view'
                ? 'projectManagement.modal.scene.detailEmpty'
                : 'projectManagement.createPage.sceneTypePlaceholder',
            )
          "
        />
        <a-alert
          v-if="scenesLoadFailed"
          type="error"
          :message="t('scenarioConfig.feedback.listFailed')"
          class="m-t-8"
        >
          <template #action>
            <a-button size="small" @click="loadScenes">{{
              t("projectManagement.createPage.retry")
            }}</a-button>
          </template>
        </a-alert>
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
            :disabled="mode === 'view'"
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
              :disabled="mode === 'view'"
              :aria-pressed="form.projectType === option.value"
              @click="handleProjectTypeChange(option)"
            >
              <span class="project-type-card__title">
                <span class="project-type-card__mark">
                  <ProjectTypeIcon :type="option.value" />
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

    <slot name="llm-prompt" />
    <div class="pc-field-row flex flex-wrap gap-16">
      <a-form-item
        :label="t('projectManagement.createPage.dateRange')"
        name="dateRange"
        required
      >
        <a-range-picker
          :value="pickerDateRange"
          value-format="YYYY-MM-DD"
          @update:value="handleDateRangeChange"
          format="YYYY-MM-DD"
          :show-time="false"
          class="basic-info-full"
          :placeholder="[
            t(
              mode === 'view'
                ? 'projectManagement.modal.scene.detailEmpty'
                : 'projectManagement.createPage.startDatePlaceholder',
            ),
            t(
              mode === 'view'
                ? 'projectManagement.modal.scene.detailEmpty'
                : 'projectManagement.createPage.endDatePlaceholder',
            ),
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
            t(
              mode === 'view'
                ? 'projectManagement.modal.scene.detailEmpty'
                : 'projectManagement.createPage.descriptionPlaceholder',
            )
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
.project-type-tab:disabled,
.project-type-card:disabled {
  cursor: default;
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
.project-type-card:not(:disabled):hover,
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
