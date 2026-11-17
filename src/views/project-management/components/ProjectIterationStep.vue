<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import { QuestionCircleOutlined } from "@ant-design/icons-vue";
import ProjectFormSection from "./ProjectFormSection.vue";
import type {
  ProjectIterationForm,
  ProjectDetailDisplay,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectIterationForm;
  draft: import("../types").ProjectFormDraft;
  snapshot?: ProjectDetailDisplay;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive({
  ...props.modelValue,
  iterationConfig: { ...props.modelValue.iterationConfig },
});

watch(
  () => props.modelValue,
  (value) => {
    Object.assign(form, value);
    form.iterationConfig = { ...value.iterationConfig };
  },
  { deep: true },
);

// 大模型自动执行沿用预标注状态展示，传统项目继续使用SALT依赖规则。
const isLlmImage = computed(
  () => props.draft.basic.projectType === "llm-image-annotation",
);
// SALT与大模型正式标注均依赖模型执行，不能回填为已关闭状态。
watch(
  () => [form.iterationEnabled, form.preAnnotationEnabled, isLlmImage.value],
  ([enabled, , modelAnnotation]) => {
    if (enabled || modelAnnotation) form.preAnnotationEnabled = true;
  },
  { immediate: true, flush: "sync" },
);

const rules: Record<string, Rule[]> = {
  targetAccuracy: [
    {
      required: true,
      type: "integer",
      min: 1,
      max: 100,
      message: t("projectManagement.createPage.accuracyRequired"),
    },
  ],
  maxRounds: [
    {
      required: true,
      type: "integer",
      min: 1,
      message: t("projectManagement.modal.dataSource.roundsRequired"),
    },
  ],
};

/** 自主学习开启时校验目标与轮数，预标注依赖由开关联动保证。 */
async function validate(): Promise<void> {
  if (form.iterationEnabled) await formRef.value?.validate();
}

/** 返回已经规范化的模型服务配置，嵌套参数使用副本。 */
function getForm(): ProjectIterationForm {
  return { ...form, iterationConfig: { ...form.iterationConfig } };
}

defineExpose<ProjectStepExpose<ProjectIterationForm>>({ validate, getForm });
</script>

<template>
  <a-form
    ref="formRef"
    :model="form"
    layout="vertical"
    :disabled="mode === 'view'"
  >
    <ProjectFormSection :title="t('projectManagement.createPage.iteration')">
      <div class="pis-switches">
        <div class="pis-switch-row">
          <span class="pis-switch-label">
            {{ t("projectManagement.createPage.preAnnotation") }}
            <a-tooltip
              :title="t('projectManagement.createPage.preAnnotationHint')"
            >
              <QuestionCircleOutlined
                class="pis-help-icon"
                :aria-label="
                  t('projectManagement.createPage.preAnnotationHint')
                "
              />
            </a-tooltip>
          </span>
          <span class="pis-switch-row__control">
            <a-switch
              v-if="
                mode !== 'view' || snapshot?.preAnnotationEnabled !== undefined
              "
              v-model:checked="form.preAnnotationEnabled"
              :aria-label="t('projectManagement.createPage.preAnnotation')"
              :disabled="mode === 'view' || form.iterationEnabled || isLlmImage"
            />
            <span v-else>{{
              t("projectManagement.modal.scene.detailEmpty")
            }}</span>
          </span>
        </div>
        <slot name="after-pre-annotation" />
        <div v-if="!isLlmImage" class="pis-switch-row">
          <span class="pis-switch-label">
            {{ t("projectManagement.createPage.modelIteration") }}
            <a-tooltip
              :title="t('projectManagement.createPage.modelIterationHint')"
            >
              <QuestionCircleOutlined
                class="pis-help-icon"
                :aria-label="
                  t('projectManagement.createPage.modelIterationHint')
                "
              />
            </a-tooltip>
          </span>
          <span class="pis-switch-row__control">
            <a-switch
              v-model:checked="form.iterationEnabled"
              :aria-label="t('projectManagement.createPage.modelIteration')"
            />
          </span>
        </div>
      </div>
      <div v-if="form.iterationEnabled && !isLlmImage" class="pis-row">
        <a-form-item
          :label="t('projectManagement.createPage.accuracy')"
          :name="['iterationConfig', 'targetAccuracy']"
          :rules="rules.targetAccuracy"
          required
        >
          <a-input-number
            v-model:value="form.iterationConfig.targetAccuracy"
            :min="1"
            :max="100"
            :precision="0"
            class="pis-full"
          />
        </a-form-item>
        <a-form-item
          :label="t('projectManagement.modal.dataSource.rounds')"
          :name="['iterationConfig', 'maxRounds']"
          :rules="rules.maxRounds"
          required
        >
          <a-input-number
            v-model:value="form.iterationConfig.maxRounds"
            :min="1"
            :precision="0"
            class="pis-full"
          />
        </a-form-item>
      </div>
      <slot name="model-settings" />
    </ProjectFormSection>
  </a-form>
</template>

<style scoped>
.pis-row {
  display: grid;
  width: min(400px, 100%);
  grid-template-columns: minmax(0, 400px);
  gap: 0;
}
.pis-switches {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 20px;
}
.pis-switch-row {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) auto;
  width: min(400px, 100%);
}
.pis-switch-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}
.pis-help-icon {
  color: var(--dm-text-3);
  cursor: help;
}
.pis-switch-row__control {
  display: inline-flex;
  justify-self: end;
}
.pis-full {
  width: 100%;
}
</style>
