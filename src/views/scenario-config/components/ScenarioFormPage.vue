<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import {
  createScenarioApi,
  getScenarioDetailApi,
  updateScenarioApi,
} from "@/api/scenario";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { useAnnotationTypeStore } from "@/stores/annotation-type";
import { useQualityPlanStore } from "@/stores/quality-plan";
import { useScenarioStore } from "@/stores/scenario";
import utils from "@/utils";
import ScenarioLabelSelector from "@/views/scenario-config/components/ScenarioLabelSelector.vue";
import ScenarioRuleSelector from "@/views/scenario-config/components/ScenarioRuleSelector.vue";
import {
  createCopyScenarioDraft,
  createScenarioDraft,
  toScenarioInput,
  validateScenarioDraft,
} from "@/views/scenario-config/scenario-form";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const scenarioStore = useScenarioStore();
const qualityPlanStore = useQualityPlanStore();
const annotationTypeStore = useAnnotationTypeStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const formRef = ref<FormInstance>();
const draft = ref(createScenarioDraft());
const submitting = ref(false);
const loadingDetail = ref(false);
const mode = computed(() => {
  if (route.name === "scenario-edit") return "edit" as const;
  if (route.name === "scenario-view") return "view" as const;
  if (route.name === "scenario-copy") return "copy" as const;
  return "create" as const;
});
const isReadonly = computed(() => mode.value === "view");
const scenarioId = computed(() => Number(route.params.id));
const pageTitleKey = computed(() => {
  if (mode.value === "edit") return "navigation.pages.scenarioEdit";
  if (mode.value === "view") return "navigation.pages.scenarioView";
  if (mode.value === "copy") return "navigation.pages.scenarioCopy";
  return "navigation.pages.scenarioCreate";
});
const submitTextKey = computed(() =>
  mode.value === "edit"
    ? "scenarioConfig.modal.actions.save"
    : "scenarioConfig.modal.actions.create",
);
const selectedLabelIds = computed(() =>
  draft.value.labelModels.map((item) => item.labelId),
);
const rules = computed<Record<string, Rule[]>>(() => ({
  sceneName: [
    {
      required: true,
      whitespace: true,
      message: t("scenarioConfig.modal.validation.name"),
    },
  ],
  annotationTypeId: [
    {
      required: true,
      message: t("scenarioConfig.modal.validation.labelingType"),
    },
  ],
  sceneDesc: [
    {
      max: 200,
      message: t("scenarioConfig.modal.validation.descriptionMax"),
    },
  ],
  qualityPlanId: [
    {
      required: true,
      message: t("scenarioConfig.modal.validation.quality"),
    },
  ],
}));
let loadVersion = 0;

/** 取消场景编辑并返回场景配置列表。 */
function handleCancel(): void {
  if (!submitting.value) void router.push({ name: "scenario-config" });
}

/** 校验场景配置并创建或更新记录，成功后刷新列表。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  try {
    await formRef.value?.validateFields();
  } catch {
    return;
  }
  if (validateScenarioDraft(draft.value).length) return;

  submitting.value = true;
  try {
    const input = toScenarioInput(utils.cloneDeep(draft.value));
    if (mode.value === "edit") {
      // 编辑路由必须具有有效场景 ID，避免向异常地址提交更新请求。
      if (!Number.isInteger(scenarioId.value)) {
        throw new Error(t("scenarioConfig.feedback.detailFailed"));
      }
      await updateScenarioApi(String(scenarioId.value), input);
    } else {
      await createScenarioApi(input);
    }
    await scenarioStore.refresh();
    message.success(t("scenarioConfig.feedback.saved"));
    await router.push({ name: "scenario-config" });
  } catch {
    message.error(t("scenarioConfig.feedback.saveFailed"));
  } finally {
    submitting.value = false;
  }
}

/** 按路由加载场景详情，复制时生成带副本后缀的新草稿。 */
async function loadPage(): Promise<void> {
  const version = ++loadVersion;
  setLayoutPath?.(() => [
    {
      path: "/scenario-config",
      title: t("navigation.menus.scenarioConfig"),
    },
    { path: route.fullPath, title: t(pageTitleKey.value) },
  ]);

  if (mode.value === "create") {
    draft.value = createScenarioDraft();
    return;
  }
  if (!Number.isInteger(scenarioId.value)) {
    message.error(t("scenarioConfig.feedback.detailFailed"));
    await router.replace({ name: "scenario-config" });
    return;
  }

  loadingDetail.value = true;
  try {
    const scenario = await getScenarioDetailApi(String(scenarioId.value));
    if (version !== loadVersion) return;
    draft.value =
      mode.value === "copy"
        ? createCopyScenarioDraft(scenario, t("scenarioConfig.copySuffix"))
        : createScenarioDraft(scenario);
  } catch {
    if (version !== loadVersion) return;
    message.error(t("scenarioConfig.feedback.detailFailed"));
    await router.replace({ name: "scenario-config" });
  } finally {
    if (version === loadVersion) loadingDetail.value = false;
  }
}

watch(
  () => route.fullPath,
  () => void loadPage(),
  { immediate: true },
);
</script>

<template>
  <main class="scenario-create-page">
    <section class="scp-panel secondary-form-page">
      <div class="scp-scroll secondary-form-body">
        <a-spin :spinning="loadingDetail">
          <a-form
            ref="formRef"
            class="scp-form"
            :model="draft"
            :rules="rules"
            layout="vertical"
            :disabled="isReadonly"
          >
            <section class="scp-section">
              <h3>{{ t("scenarioConfig.modal.basic.title") }}</h3>
              <a-row :gutter="24">
                <a-col :span="12">
                  <a-form-item
                    name="sceneName"
                    :label="t('scenarioConfig.modal.basic.name')"
                  >
                    <a-input v-model:value="draft.sceneName" size="large" />
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item
                    name="annotationTypeId"
                    :label="t('scenarioConfig.modal.basic.labelingType')"
                  >
                    <a-select
                      v-model:value="draft.annotationTypeId"
                      :loading="annotationTypeStore.status === 'loading'"
                      :placeholder="
                        t('scenarioConfig.modal.placeholders.labelingType')
                      "
                      size="large"
                    >
                      <a-select-option
                        v-for="item in annotationTypeStore.annotationTypes"
                        :key="item.annotationTypeId"
                        :value="item.annotationTypeId"
                      >
                        {{ item.annotationTypeName }}
                      </a-select-option>
                    </a-select>
                  </a-form-item>
                </a-col>
              </a-row>
              <a-form-item
                class="m-t-8"
                name="sceneDesc"
                :label="t('scenarioConfig.modal.basic.description')"
              >
                <a-textarea
                  v-model:value="draft.sceneDesc"
                  :auto-size="{ minRows: 3, maxRows: 5 }"
                  :placeholder="
                    t('scenarioConfig.modal.placeholders.description')
                  "
                />
              </a-form-item>
            </section>

            <section class="scp-section">
              <ScenarioLabelSelector
                v-model:labels="draft.labelModels"
                :readonly="isReadonly"
              />
            </section>

            <section class="scp-section">
              <ScenarioRuleSelector
                v-model:value="draft.ruleMappings"
                :selected-label-ids="selectedLabelIds"
                :readonly="isReadonly"
              />
            </section>

            <section class="scp-section">
              <h3>{{ t("scenarioConfig.modal.quality.title") }}</h3>
              <a-form-item
                name="qualityPlanId"
                :label="t('scenarioConfig.modal.quality.field')"
              >
                <a-select
                  v-model:value="draft.qualityPlanId"
                  :loading="qualityPlanStore.status === 'loading'"
                  :placeholder="t('scenarioConfig.modal.placeholders.quality')"
                  size="large"
                >
                  <a-select-option
                    v-for="plan in qualityPlanStore.qualityPlans"
                    :key="plan.id"
                    :value="plan.id"
                  >
                    {{ plan.name }}
                  </a-select-option>
                </a-select>
              </a-form-item>
            </section>
          </a-form>
        </a-spin>
      </div>

      <footer class="scp-footer secondary-form-footer">
        <a-button
          v-if="!isReadonly"
          size="large"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ t(submitTextKey) }}
        </a-button>
        <a-button size="large" :disabled="submitting" @click="handleCancel">
          {{
            t(
              isReadonly
                ? "scenarioConfig.modal.actions.back"
                : "scenarioConfig.modal.actions.cancel",
            )
          }}
        </a-button>
      </footer>
    </section>
  </main>
</template>

<style scoped lang="less">
.scenario-create-page {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

.scp-panel {
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.scp-scroll {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 20px 24px;
}

.scp-form {
  box-sizing: border-box;
  width: 100%;
  max-width: calc(100% * 2 / 3);
}

.scp-section {
  margin-bottom: 18px;
}

.scp-section h3 {
  margin: 0 0 20px;
  color: var(--dm-text);
}

.scp-section :deep(.ant-form-item:last-child) {
  margin-bottom: 0;
}

.scp-section :deep(.ant-form-item-label > label) {
  color: #1f1f1f;
  font-weight: 600;
}

.scp-footer {
  display: flex;
  flex: 0 0 auto;
  justify-content: flex-start;
  gap: 12px;
  padding: 18px 24px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}

@media (width <= 768px) {
  .scp-section :deep(.ant-col-12) {
    max-width: 100%;
    flex: 0 0 100%;
  }
}
</style>
