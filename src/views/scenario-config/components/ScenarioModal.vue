<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { FormInstance } from "ant-design-vue";
import { message } from "ant-design-vue";
import {
  createScenarioApi,
  updateScenarioApi,
  type Scenario,
} from "@/api/scenario";
import utils from "@/utils";
import {
  createCopyScenarioDraft,
  createScenarioDraft,
  validateScenarioDraft,
  toScenarioInput,
  type ScenarioDraft,
  type ScenarioModalMode,
} from "../scenario-form";
import { useQualityPlanStore } from "@/stores/quality-plan";
import { useAnnotationTypeStore } from "@/stores/annotation-type";
import ScenarioLabelSelector from "./ScenarioLabelSelector.vue";
import ScenarioRuleSelector from "./ScenarioRuleSelector.vue";
import FormShell from "@/components/Form/FormShell.vue";
import FormPageShell from "@/components/Form/FormPageShell.vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    mode: ScenarioModalMode;
    scenario: Scenario | null;
    standalone?: boolean;
  }>(),
  { standalone: false },
);
const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "saved"): void;
}>();
const { t } = useI18n();
const qualityPlanStore = useQualityPlanStore();
const annotationTypeStore = useAnnotationTypeStore();
const formRef = ref<FormInstance>();
const draft = ref<ScenarioDraft>(createScenarioDraft());
const submitting = ref(false);
// 创建成功至刷新/返回结束之间继续锁定表单，避免再次创建同一场景。
const submitted = ref(false);
const isReadonly = computed(() => props.mode === "view");
const selectedLabelIds = computed(() =>
  draft.value.labelModels.map((item) => item.labelId),
);
const title = computed(() => `scenarioConfig.modal.title.${props.mode}`);
const formHeaderMode = computed(() => {
  if (props.mode === "view") return "read" as const;
  if (props.mode === "edit" || props.mode === "copy") return "update" as const;
  return "create" as const;
});
const submitText = computed(() =>
  props.mode === "edit"
    ? "scenarioConfig.modal.actions.save"
    : "scenarioConfig.modal.actions.create",
);
// 新增路由复用业务表单，只将外层替换为标准二级页面，其他模式保留弹窗。
const shellComponent = computed(() =>
  props.standalone ? FormPageShell : FormShell,
);
const actionsSlot = computed(() => (props.standalone ? "actions" : "footer"));
const shellProps = computed(() =>
  props.standalone
    ? {}
    : {
        open: props.open,
        width: 980,
        wrapClassName: "form-modal",
        maskClosable: !submitting.value,
        keyboard: !submitting.value,
        closable: !submitting.value,
        destroyOnClose: true,
      },
);
const formClasses = computed(() => ({
  "app-form-page-form": props.standalone,
}));
const sectionTitleClass = computed(() =>
  props.standalone ? "font-md" : undefined,
);

watch(
  () => [props.open, props.mode, props.scenario] as const,
  ([open]) => {
    if (!open) return;
    submitted.value = false;
    submitting.value = false;
    draft.value =
      props.mode === "copy" && props.scenario
        ? createCopyScenarioDraft(
            props.scenario,
            t("scenarioConfig.copySuffix"),
          )
        : createScenarioDraft(props.scenario ?? undefined);
  },
  { deep: true, immediate: true },
);

/** 关闭容器或返回列表；提交期间保留当前表单会话。 */
function handleCancel(): void {
  if (!submitting.value) emit("update:open", false);
}

/** 校验完整草稿并保存隔离副本，提交中阻止重复请求。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  if (isReadonly.value) {
    emit("update:open", false);
    return;
  }
  submitting.value = true;
  try {
    // 字段校验错误显示在原位，不作为接口保存失败处理。
    try {
      await formRef.value?.validateFields();
    } catch {
      return;
    }
    if (validateScenarioDraft(draft.value).length) return;
    const input = toScenarioInput(utils.cloneDeep(draft.value));
    // 编辑替换当前场景，新增和复制均创建新记录。
    if (props.mode === "edit" && props.scenario) {
      await updateScenarioApi(String(props.scenario.sceneId), input);
    } else {
      await createScenarioApi(input);
    }
    message.success(t("scenarioConfig.feedback.saved"));
    submitted.value = props.standalone;
    emit("saved");
    // 新增页由 saved 处理刷新和返回，避免同时触发两次路由跳转。
    if (!props.standalone) emit("update:open", false);
  } catch {
    message.error(t("scenarioConfig.feedback.saveFailed"));
  } finally {
    if (!submitted.value) submitting.value = false;
  }
}
</script>

<template>
  <component
    :is="shellComponent"
    v-bind="shellProps"
    :class="{ 'scenario-create-form-page': standalone }"
    @cancel="handleCancel"
  >
    <template #title>
      <DmAppFormHeader :mode="formHeaderMode">
        <template #title>{{ $t(title) }}</template>
        <template #subtitle>{{ $t("scenarioConfig.modal.subtitle") }}</template>
      </DmAppFormHeader>
    </template>

    <a-form
      ref="formRef"
      :model="draft"
      :class="formClasses"
      layout="vertical"
      :disabled="isReadonly || submitting"
    >
      <section class="scm-section">
        <h3 :class="sectionTitleClass">
          {{ $t("scenarioConfig.modal.basic.title") }}
        </h3>
        <a-row class="scm-basic-row" :gutter="24" justify="space-between">
          <a-col :span="12"
            ><a-form-item
              name="sceneName"
              :label="$t('scenarioConfig.modal.basic.name')"
              :rules="[
                {
                  required: true,
                  whitespace: true,
                  message: $t('scenarioConfig.modal.validation.name'),
                },
              ]"
              ><a-input v-model:value="draft.sceneName" /></a-form-item
          ></a-col>
          <a-col :span="12"
            ><a-form-item
              name="annotationTypeId"
              :label="$t('scenarioConfig.modal.basic.labelingType')"
              :rules="[
                {
                  required: true,
                  message: $t('scenarioConfig.modal.validation.labelingType'),
                },
              ]"
              ><a-select
                v-model:value="draft.annotationTypeId"
                :loading="annotationTypeStore.status === 'loading'"
                ><a-select-option
                  v-for="item in annotationTypeStore.annotationTypes"
                  :key="item.annotationTypeId"
                  :value="item.annotationTypeId"
                  >{{ item.annotationTypeName }}</a-select-option
                ></a-select
              ></a-form-item
            ></a-col
          >
        </a-row>
        <a-form-item :label="$t('scenarioConfig.modal.basic.description')"
          ><a-textarea
            v-model:value="draft.sceneDesc"
            :rows="1"
            class="app-description-textarea"
        /></a-form-item>
      </section>
      <section class="scm-section">
        <a-form-item
          class="scm-label-field"
          name="labelModels"
          :rules="[
            {
              type: 'array',
              required: true,
              min: 1,
              message: $t('scenarioConfig.modal.validation.labels'),
            },
          ]"
        >
          <ScenarioLabelSelector
            v-model:labels="draft.labelModels"
            :title-class="sectionTitleClass"
            :readonly="isReadonly || submitting"
          />
        </a-form-item>
      </section>
      <section class="scm-section">
        <ScenarioRuleSelector
          v-model:value="draft.ruleMappings"
          :title-class="sectionTitleClass"
          :selected-label-ids="selectedLabelIds"
          :readonly="isReadonly || submitting"
        />
      </section>
      <section class="scm-section">
        <h3 :class="sectionTitleClass">
          {{ $t("scenarioConfig.modal.quality.title") }}
        </h3>
        <a-form-item
          name="qualityPlanId"
          :label="$t('scenarioConfig.modal.quality.field')"
          :rules="[
            {
              required: true,
              message: $t('scenarioConfig.modal.validation.quality'),
            },
          ]"
          ><a-select
            v-model:value="draft.qualityPlanId"
            :loading="qualityPlanStore.status === 'loading'"
            ><a-select-option
              v-for="plan in qualityPlanStore.qualityPlans"
              :key="plan.id"
              :value="plan.id"
              >{{ plan.name }}</a-select-option
            ></a-select
          ></a-form-item
        >
      </section>
    </a-form>
    <template #[actionsSlot]
      ><a-button
        v-if="props.standalone && !isReadonly"
        type="primary"
        :loading="submitting"
        @click="handleSubmit"
        >{{ $t("common.confirmAction") }}</a-button
      ><a-button
        v-if="props.standalone || !isReadonly"
        :disabled="submitting"
        @click="handleCancel"
        >{{
          $t(
            props.standalone
              ? "common.cancel"
              : "scenarioConfig.modal.actions.cancel",
          )
        }}</a-button
      ><a-button
        v-if="!props.standalone"
        type="primary"
        :loading="submitting"
        @click="handleSubmit"
        >{{
          $t(isReadonly ? "scenarioConfig.modal.actions.close" : submitText)
        }}</a-button
      ></template
    >
  </component>
</template>

<style scoped lang="less">
.scm-section {
  padding: 18px;
  margin-bottom: 14px;
  border: 1px solid var(--dm-border-2);
  border-radius: 12px;
}

.scm-section h3 {
  margin: 0 0 16px;
  color: var(--dm-text);
}

/* 与新建项目一致：四个区块共享页面卡片，只以内缩灰线分隔。 */
.scenario-create-form-page :deep(form.app-form-page-form) {
  width: 100%;
}
.scenario-create-form-page .scm-section {
  padding: 20px 0;
  margin: 0;
  border: 0;
  border-radius: 0;
}
.scenario-create-form-page .scm-section:first-child {
  padding-top: 0;
}
.scenario-create-form-page .scm-section:not(:last-child) {
  border-bottom: 1px solid var(--dm-border-2);
}
.scenario-create-form-page .scm-section:last-child {
  padding-bottom: 0;
}
.scenario-create-form-page .scm-section :deep(h3) {
  font-weight: 600;
}
.scenario-create-form-page
  .scm-label-field
  :deep(.ant-form-item-control-input-content) {
  width: 100%;
  max-width: none;
}
/* 只约束业务布局行，避免表单项内部栅格被400px的flex基准撑高。 */
.scenario-create-form-page .scm-basic-row {
  width: min(816px, 100%);
  margin-inline: 0 !important;
  gap: 0 16px;
}
.scenario-create-form-page .scm-basic-row > :deep(.ant-col) {
  flex: 0 1 400px;
  max-width: 100%;
  padding-inline: 0 !important;
}
/* 标签选择框与标准控件对齐，换行后保留各框独立的滚动高度。 */
.scenario-create-form-page :deep(.scenario-label-selector) {
  width: min(816px, 100%);
}
.scenario-create-form-page :deep(.sls-grid) {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  height: auto;
}
.scenario-create-form-page :deep(.sls-panel) {
  flex: 0 1 400px;
  width: 400px;
  min-width: 0;
  max-width: 100%;
  height: 300px;
}
/* 规则卡片与标准控件等宽；剩余空间不足400px时换行，窄屏允许收缩。 */
.scenario-create-form-page :deep(.scenario-rule-selector) {
  width: min(816px, 100%);
}
.scenario-create-form-page :deep(.srs-grid) {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.scenario-create-form-page :deep(.srs-card) {
  flex: 0 1 400px;
  width: 400px;
  min-width: 0;
  max-width: 100%;
}
</style>
