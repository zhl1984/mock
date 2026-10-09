<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import { message } from "ant-design-vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import { getScenarioDetailApi, type Scenario } from "@/api/scenario";
import { useAnnotationTypeStore } from "@/stores/annotation-type";
import { useScenarioStore } from "@/stores/scenario";
import type {
  ProjectModalMode,
  ProjectSceneForm,
  ProjectStepExpose,
} from "../types";
const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectSceneForm;
  draft: import("../types").ProjectFormDraft;
}>();
const emit = defineEmits<{ "update:modelValue": [value: ProjectSceneForm] }>();
const { t } = useI18n();
const annotationTypeStore = useAnnotationTypeStore();
const scenarioStore = useScenarioStore();
const formRef = ref<FormInstance>();
const scenarioDetail = ref<Scenario | null>(null);
// 随场景详情更新卡片规则及空态，隐藏禁用项并保留原始详情。
const enabledRuleMappings = computed(() =>
  (scenarioDetail.value?.ruleMappings ?? []).filter(
    (item) => item.status !== "DISABLED",
  ),
);
const scenarioDetailLoading = ref(false);
const optionsError = ref(false);
const detailError = ref(false);
let detailRequest = 0;
let disposed = false;
const form = reactive({ ...props.modelValue });
// 仅接收外层的重置和回显；本地编辑由具名事件输出完整快照。
watch(
  () => props.modelValue,
  (value) => Object.assign(form, value),
  { deep: true },
);
const rules: Record<string, Rule[]> = {
  annotationTypeId: [
    {
      required: true,
      message: t("projectManagement.modal.scene.typeRequired"),
    },
  ],
  sceneId: [
    {
      required: true,
      message: t("projectManagement.modal.scene.sceneRequired"),
    },
  ],
};
const annotationTypeOptions = computed(() =>
  annotationTypeStore.annotationTypes.map((item) => ({
    label: item.annotationTypeName,
    value: item.annotationTypeId,
  })),
);
const sceneOptions = computed(() =>
  scenarioStore.scenarios
    .filter((item) => item.annotationTypeId === form.annotationTypeId)
    .map((item) => ({ label: item.sceneName, value: item.sceneId })),
);

/** 先清空旧场景及联动详情，再默认选择当前类型的首个真实候选。 */
async function handleAnnotationTypeChange(value: unknown): Promise<void> {
  form.annotationTypeId = typeof value === "number" ? value : undefined;
  const typeId = form.annotationTypeId;
  form.sceneId = undefined;
  emit("update:modelValue", getForm());
  formRef.value?.clearValidate("sceneId");
  // 让清空先传播到详情及成员区，避免跨类型沿用旧质量方案的分配。
  await nextTick();
  if (typeId === undefined) return;
  try {
    await scenarioStore.initialize();
    // 等待期间切换类型、手选场景或卸载后，不再应用旧操作的默认值。
    if (
      disposed ||
      form.annotationTypeId !== typeId ||
      form.sceneId !== undefined
    )
      return;
    form.sceneId = sceneOptions.value[0]?.value;
    emit("update:modelValue", getForm());
  } catch {
    if (!disposed && form.annotationTypeId === typeId)
      optionsError.value = true;
  }
}
/** 将场景变更即时通知成员区，详情由监听统一加载。 */
function handleSceneChange(value: unknown): void {
  form.sceneId = typeof value === "number" ? value : undefined;
  emit("update:modelValue", getForm());
}
/** 等待共享配置初始化；失败留在当前分区并提供重试。 */
async function loadOptions(): Promise<void> {
  optionsError.value = false;
  try {
    await Promise.all([
      annotationTypeStore.initialize(),
      scenarioStore.initialize(),
    ]);
    // 初次加载或失败重试完成后补齐默认项，保留已有手动选择和详情回显。
    if (
      !disposed &&
      props.mode === "create" &&
      form.annotationTypeId !== undefined &&
      form.sceneId === undefined
    ) {
      form.sceneId = sceneOptions.value[0]?.value;
      emit("update:modelValue", getForm());
    }
  } catch {
    if (!disposed) optionsError.value = true;
  }
}
/** 根据当前场景加载详情，展示其标签、规则和质量方案。 */
async function loadScenarioDetail(sceneId: number | undefined): Promise<void> {
  const request = ++detailRequest;
  scenarioDetail.value = null;
  detailError.value = false;
  scenarioDetailLoading.value = false;
  if (sceneId === undefined) return;
  scenarioDetailLoading.value = true;
  try {
    const detail = await getScenarioDetailApi(String(sceneId));
    // 用户已切场景或卸载时，旧请求不得覆盖当前选项及加载状态。
    if (request !== detailRequest) return;
    if (
      !detail ||
      detail.sceneId !== sceneId ||
      !Array.isArray(detail.labelModelMappings) ||
      (detail.ruleMappings !== null && !Array.isArray(detail.ruleMappings))
    )
      throw new Error("Invalid scenario detail");
    scenarioDetail.value = detail;
  } catch {
    if (request !== detailRequest) return;
    detailError.value = true;
    message.error(t("projectManagement.modal.scene.detailLoadFailed"));
  } finally {
    if (request === detailRequest) scenarioDetailLoading.value = false;
  }
}
/** 重试当前场景，复用相同的响应失效保护。 */
function handleDetailRetry(): void {
  void loadScenarioDetail(form.sceneId);
}
/** 校验标注类型与标注场景必填项。 */
async function validate(): Promise<void> {
  await formRef.value?.validate();
  if (
    annotationTypeStore.status !== "initialized" ||
    scenarioStore.status !== "initialized" ||
    scenarioDetailLoading.value ||
    !scenarioDetail.value
  ) {
    throw new Error(t("projectManagement.modal.dependenciesNotReady"));
  }
  // 下拉候选刷新后，已移除的类型或不匹配的场景不允许继续提交。
  if (
    !annotationTypeOptions.value.some(
      (item) => item.value === form.annotationTypeId,
    ) ||
    !sceneOptions.value.some((item) => item.value === form.sceneId) ||
    scenarioDetail.value.annotationTypeId !== form.annotationTypeId
  ) {
    throw new Error(t("projectManagement.modal.selectionUnavailable"));
  }
}
/** 返回标注场景步骤的独立快照。 */
function getForm(): ProjectSceneForm {
  return { ...form };
}
defineExpose<ProjectStepExpose<ProjectSceneForm>>({ validate, getForm });
// 监听当前场景详情；卸载递增请求序号，使未完成的响应失效。
watch(() => form.sceneId, loadScenarioDetail, { immediate: true });
onMounted(loadOptions);
onBeforeUnmount(() => {
  disposed = true;
  detailRequest += 1;
});
</script>
<template>
  <a-form
    ref="formRef"
    class="project-scene-step"
    :model="form"
    :rules="rules"
    layout="vertical"
    :disabled="mode === 'view'"
    size="middle"
  >
    <a-alert
      v-if="optionsError"
      class="m-b-16"
      type="error"
      show-icon
      :message="t('projectManagement.modal.scene.optionsLoadFailed')"
    >
      <template #action
        ><a-button size="small" @click="loadOptions">{{
          t("projectManagement.modal.retry")
        }}</a-button></template
      >
    </a-alert>
    <div class="psc-row">
      <a-form-item
        :label="t('projectManagement.modal.scene.type')"
        name="annotationTypeId"
        required
      >
        <a-select
          :value="form.annotationTypeId"
          :options="annotationTypeOptions"
          :loading="annotationTypeStore.status === 'loading'"
          show-search
          option-filter-prop="label"
          :placeholder="t('projectManagement.modal.scene.typePlaceholder')"
          @update:value="handleAnnotationTypeChange"
        />
      </a-form-item>
      <a-form-item
        :label="t('projectManagement.modal.scene.scene')"
        name="sceneId"
        required
      >
        <a-select
          :value="form.sceneId"
          :options="sceneOptions"
          :loading="scenarioStore.status === 'loading'"
          :disabled="mode === 'view' || form.annotationTypeId === undefined"
          show-search
          option-filter-prop="label"
          :placeholder="t('projectManagement.modal.scene.scenePlaceholder')"
          @update:value="handleSceneChange"
        />
      </a-form-item>
    </div>
    <a-alert
      v-if="detailError"
      type="error"
      show-icon
      :message="t('projectManagement.modal.scene.detailLoadFailed')"
    >
      <template #action
        ><a-button size="small" @click="handleDetailRetry">{{
          t("projectManagement.modal.retry")
        }}</a-button></template
      >
    </a-alert>
    <a-spin :spinning="scenarioDetailLoading">
      <section v-if="scenarioDetail" class="psc-detail">
        <h3 class="font-md">{{ scenarioDetail.sceneName }}</h3>
        <p class="font-sm">
          {{
            scenarioDetail.sceneDesc ||
            t("projectManagement.modal.scene.detailEmpty")
          }}
        </p>
        <div class="psc-group">
          <div class="psc-label font-sm">
            {{ t("projectManagement.modal.scene.labels") }}
          </div>
          <div class="psc-wrap">
            <a-tag
              v-for="item in scenarioDetail.labelModelMappings"
              :key="item.labelId"
              color="blue"
            >
              {{ item.labelName }}
            </a-tag>
            <em v-if="!scenarioDetail.labelModelMappings.length">
              {{ t("projectManagement.modal.scene.detailEmpty") }}
            </em>
          </div>
        </div>
        <div class="psc-group">
          <div class="psc-label font-sm">
            {{ t("projectManagement.modal.scene.rules") }}
          </div>
          <div class="psc-wrap">
            <a-tag
              v-for="item in enabledRuleMappings"
              :key="item.id"
              color="green"
            >
              {{ item.ruleName }}
            </a-tag>
            <em v-if="!enabledRuleMappings.length">
              {{ t("projectManagement.modal.scene.detailEmpty") }}
            </em>
          </div>
        </div>
        <div class="psc-group">
          <div class="psc-label font-sm">
            {{ t("projectManagement.modal.scene.qualityPlan") }}
          </div>
          <div class="psc-wrap">
            <a-tag color="orange">{{ scenarioDetail.qualityPlanName }}</a-tag>
          </div>
        </div>
      </section>
    </a-spin>
  </a-form>
</template>
<style scoped>
.psc-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}
@media (max-width: 640px) {
  .psc-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
.psc-detail {
  min-height: 3em;
  padding: 16px;
  border-radius: 8px;
  background: var(--dm-bg-layout);
}
.psc-detail h3 {
  margin-bottom: 4px;
  font-weight: bold;
}
.psc-detail p {
  margin-bottom: 10px;
  color: var(--dm-text-3);
}
.psc-group {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 0;
}
.psc-group .psc-label {
  flex-basis: 80px;

  line-height: 22px;
  color: var(--dm-text-2);
}
.psc-group .psc-wrap {
  flex: 1;
}
.psc-group .psc-wrap > :deep(.ant-tag) {
  margin: 2px 4px;
  border-radius: 4px;
}
.psc-group em {
  color: var(--dm-text-3);

  font-style: normal;
}
</style>
