<template>
  <a-alert message="Demo 模拟数据，不调用保存接口" type="info" />
  <a-empty v-if="missing" description="未找到质检消息" />
  <a-empty
    v-else-if="targetInvalid"
    :description="t('scenarioQuality.targetUnavailable')"
  />
  <PublicQcForm
    v-else-if="useTemplates"
    v-model:form="publicForm"
    :target="target"
    :validation-requested="validationRequested"
    :view-only="viewOnly"
  />
  <DemoQcForm
    v-else
    v-model:form="form"
    :validation-requested="validationRequested"
    :view-only="viewOnly"
  />
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { i18n } from "@/locales";
import { QUALITY_COMMENT_MAX_LENGTH } from "@/quality-comment/validation";
import DemoQcForm from "./templates/QcForm.vue";
import PublicQcForm from "../../templates/QcForm.vue";
import {
  validateQualityForm,
  type QualityFormData,
} from "../../templates/qualityComment";
import { readQualityTarget } from "../common/qualityContext";
import { DEMO_QUALITY_HISTORY, createQualityHistory } from "./mock";
import { validateQcForm, type QcFormData } from "./templates/qcForm";
import type { ScenarioLayoutMessageProps } from "../../type";

const props = defineProps<Partial<ScenarioLayoutMessageProps>>();
const emit = defineEmits<{ (event: "quality-ready"): void }>();
const route = useRoute();
const t = i18n.global.t;
const useTemplates = ref(route.query.qcForm === "templates");
const form = ref<QcFormData>({ annotationId: "", opinion: "" });
const severity = ref<QualityFormData["severity"]>("MUST_FIX");
const validationRequested = ref(false);
// 查看模式由路由决定，不因切换展示模板变成可编辑。
const viewOnly = computed(() => route.query.mode === "view");
const itemId = computed(() =>
  typeof route.params?.itemId === "string" ? route.params.itemId : "",
);
const records = computed(() => createQualityHistory(itemId.value));
const record = computed(() =>
  records.value.find((item) => item.qcId === route.query.qcId),
);
const demoRecord = computed(() =>
  DEMO_QUALITY_HISTORY.find((item) => item.qcId === route.query.qcId),
);
const missing = computed(
  () => viewOnly.value && !record.value && !demoRecord.value,
);
// 目标固定在路由初始化快照/历史记录，不读取标签面板当前激活项。
const target = computed(() =>
  viewOnly.value
    ? (record.value?.target ?? null)
    : readQualityTarget(route.query.qualityTarget, itemId.value),
);
const targetInvalid = computed(
  () =>
    !target.value &&
    (useTemplates.value || route.query.qualityTarget !== undefined),
);
// 两套 UI 共用正文；旧 UI 不展示的性质和对象快照仍由 layout 保持。
const publicForm = computed<QualityFormData>({
  get: () => ({ content: form.value.opinion, severity: severity.value }),
  set: (value) => {
    form.value = { ...form.value, opinion: value.content };
    severity.value = value.severity;
  },
});

// 仅业务上下文变化时重置草稿；展示切换不能重置正文和目标。卸载由 Vue 清理。
watch(
  [viewOnly, () => route.query.qcId, () => route.query.qualityTarget, itemId],
  () => {
    const history = record.value;
    form.value = {
      annotationId:
        history?.annotationId ??
        demoRecord.value?.annotationId ??
        (viewOnly.value ? "" : "demo-annotation-1"),
      opinion: useTemplates.value
        ? (history?.content ?? "")
        : (demoRecord.value?.opinion ?? history?.content ?? ""),
    };
    severity.value = history?.severity ?? "MUST_FIX";
    validationRequested.value = false;
  },
  { immediate: true },
);

// 按当前组件切换展示，查看历史切换时使用对应记录的正式字段；编辑草稿不重置。
const unregisterMessage = props.registerMessageHandler?.((message) => {
  if (message.source !== "scenario" || message.type !== "QC_FORM_SWITCH")
    return;
  const selection = (message.payload as { form?: unknown } | undefined)?.form;
  if (selection !== "demo" && selection !== "templates") return;
  if (useTemplates.value === (selection === "templates")) return;
  useTemplates.value = selection === "templates";
  if (viewOnly.value)
    form.value = {
      ...form.value,
      opinion: useTemplates.value
        ? (record.value?.content ?? "")
        : (demoRecord.value?.opinion ?? record.value?.content ?? ""),
    };
});
onBeforeUnmount(() => unregisterMessage?.());
// 注册完成才通知宿主补发选择，避免首次冷加载期间切换消息丢失。
onMounted(() => emit("quality-ready"));

// 查看不参与收集；切换只读和卸载均注销旧处理器。
watch(
  [viewOnly, () => props.registerCollector],
  ([readonly, registerCollector], _previous, onCleanup) => {
    if (readonly || !registerCollector) return;
    const unregister = registerCollector("quality-submit", () => {
      validationRequested.value = true;
      // 原 Demo 无对象上下文时沿用旧校验；对象意见无论展示哪个版本都保留完整约束。
      const publicCollection =
        useTemplates.value || route.query.qualityTarget !== undefined;
      const errorKey = publicCollection
        ? validateQualityForm(publicForm.value)
        : "";
      const error = targetInvalid.value
        ? t("scenarioQuality.targetUnavailable")
        : publicCollection
          ? errorKey
            ? t(errorKey, { max: QUALITY_COMMENT_MAX_LENGTH })
            : ""
          : validateQcForm(form.value);
      if (error) return { status: false, message: error, data: undefined };
      return {
        status: true,
        message: "",
        data: publicCollection
          ? {
              content: form.value.opinion.trim(),
              severity: severity.value,
              target: target.value,
            }
          : {
              annotationId: form.value.annotationId.trim(),
              opinion: form.value.opinion.trim(),
            },
      };
    });
    onCleanup(unregister);
  },
  { immediate: true },
);
</script>
