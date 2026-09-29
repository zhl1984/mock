<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import { useQualityPlanStore } from "@/stores/quality-plan";
import type {
  ProjectModalMode,
  ProjectQualityPlanForm,
  ProjectStepExpose,
} from "../types";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectQualityPlanForm;
  draft: import("../types").ProjectFormDraft;
}>();
const emit = defineEmits<{
  (event: "update:modelValue", value: ProjectQualityPlanForm): void;
}>();
const { t } = useI18n();
const qualityPlanStore = useQualityPlanStore();
const formRef = ref<FormInstance>();
const loadError = ref(false);
const form = reactive({ ...props.modelValue });

watch(
  () => props.modelValue,
  (value) => Object.assign(form, value),
  { deep: true },
);

watch(
  () => form.qualityPlanId,
  (qualityPlanId) => emit("update:modelValue", { qualityPlanId }),
);

const options = computed(() =>
  qualityPlanStore.qualityPlans.map((plan) => ({
    label: plan.name,
    value: plan.id,
  })),
);
const rules: Record<string, Rule[]> = {
  qualityPlanId: [
    {
      required: true,
      message: t("projectManagement.createPage.qualityPlanRequired"),
    },
  ],
};

async function loadPlans() {
  loadError.value = false;
  try {
    await qualityPlanStore.initialize();
  } catch {
    loadError.value = true;
  }
}

async function validate(): Promise<void> {
  if (loadError.value)
    throw new Error(t("projectManagement.createPage.qualityPlanLoadFailed"));
  await formRef.value?.validate();
}

function getForm(): ProjectQualityPlanForm {
  return { ...form };
}

defineExpose<ProjectStepExpose<ProjectQualityPlanForm>>({ validate, getForm });
onMounted(loadPlans);
</script>

<template>
  <a-form
    ref="formRef"
    :model="form"
    :rules="rules"
    layout="vertical"
    :disabled="mode === 'view'"
  >
    <a-form-item
      :label="t('projectManagement.createPage.qualityPlanSelect')"
      name="qualityPlanId"
      required
    >
      <a-select
        v-model:value="form.qualityPlanId"
        :options="options"
        :loading="qualityPlanStore.status === 'loading'"
        show-search
        option-filter-prop="label"
        :placeholder="t('projectManagement.createPage.qualityPlanPlaceholder')"
      />
    </a-form-item>
    <a-alert
      v-if="loadError"
      type="error"
      :message="t('projectManagement.createPage.qualityPlanLoadFailed')"
    >
      <template #action>
        <a-button size="small" @click="loadPlans">{{
          t("projectManagement.createPage.retry")
        }}</a-button>
      </template>
    </a-alert>
  </a-form>
</template>
