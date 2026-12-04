<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import { useQualityPlanStore } from "@/stores/quality-plan";
import type {
  ProjectModalMode,
  ProjectDetailDisplay,
  ProjectQualityPlanForm,
  ProjectStepExpose,
} from "../types";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectQualityPlanForm;
  draft: import("../types").ProjectFormDraft;
  snapshot?: Pick<ProjectDetailDisplay, "qualityPlan">;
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

// 详情只显示方案快照；名称作为展示值，不写回数值 ID 字段或全局 Store。
const selectedValue = computed({
  get: () =>
    props.mode === "view"
      ? props.snapshot?.qualityPlan?.name
      : form.qualityPlanId,
  set: (value: number | string | undefined) => {
    if (props.mode !== "view")
      form.qualityPlanId = typeof value === "number" ? value : undefined;
  },
});
const options = computed(() => {
  if (props.mode === "view") {
    const plan = props.snapshot?.qualityPlan;
    return plan ? [{ label: plan.name, value: plan.name }] : [];
  }
  return qualityPlanStore.qualityPlans.map((plan) => ({
    label: plan.name,
    value: plan.id,
  }));
});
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

/** 保存质检方案名称和审核层级，不依赖重开时当前方案集合。 */
function getSnapshot(): Partial<ProjectDetailDisplay> {
  const plan = qualityPlanStore.qualityPlans.find(
    (item) => item.id === form.qualityPlanId,
  );
  return {
    qualityPlan: plan
      ? { name: plan.name, levelCount: plan.levelCount }
      : undefined,
  };
}

defineExpose<ProjectStepExpose<ProjectQualityPlanForm>>({
  validate,
  getForm,
  getSnapshot,
});
onMounted(() => {
  // 详情不依赖当前方案列表，也不显示与回显无关的重试交互。
  if (props.mode !== "view") void loadPlans();
});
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
        v-model:value="selectedValue"
        :options="options"
        :loading="qualityPlanStore.status === 'loading'"
        show-search
        option-filter-prop="label"
        :placeholder="
          t(
            mode === 'view'
              ? 'projectManagement.modal.scene.detailEmpty'
              : 'projectManagement.createPage.qualityPlanPlaceholder',
          )
        "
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
