<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import ProjectFormSection from "./ProjectFormSection.vue";
import type {
  ProjectIterationForm,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectIterationForm;
  draft: import("../types").ProjectFormDraft;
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

async function validate(): Promise<void> {
  if (form.iterationEnabled) await formRef.value?.validate();
}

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
          <span>{{ t('projectManagement.createPage.preAnnotation') }}</span>
          <a-switch v-model:checked="form.preAnnotationEnabled" />
        </div>
        <div class="pis-switch-row">
          <span>{{ t('projectManagement.createPage.modelIteration') }}</span>
        <a-switch
          v-model:checked="form.iterationEnabled"
          :aria-label="t('projectManagement.createPage.modelIteration')"
        />
        </div>
      </div>
      <div v-if="form.iterationEnabled" class="pis-row">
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
    </ProjectFormSection>
  </a-form>
</template>

<style scoped>
.pis-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}
.pis-switches {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 20px;
}
.pis-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 40%;
}
.pis-full {
  width: 100%;
}
@media (width <= 640px) {
  .pis-row {
    grid-template-columns: 1fr;
    gap: 0;
  }
}
</style>
