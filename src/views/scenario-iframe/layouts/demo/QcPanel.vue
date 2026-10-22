<template>
  <a-alert message="Demo 模拟数据，不调用保存接口" type="info" />
  <a-empty v-if="missing" description="未找到质检消息" />
  <DemoQcForm
    v-else
    v-model:form="form"
    :validation-requested="validationRequested"
    :view-only="viewOnly"
  />
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import DemoQcForm from "./templates/QcForm.vue";
import { DEMO_QUALITY_HISTORY } from "./mock";
import { validateQcForm } from "./templates/qcForm";
import type { QcFormData } from "./templates/qcForm";
import type { ScenarioLayoutMessageProps } from "../../type";
// 显式接收管理器的通信属性，避免未使用的字段进入多根节点的 $attrs。
const props = defineProps<Partial<ScenarioLayoutMessageProps>>();
const route = useRoute();
const form = ref<QcFormData>({ annotationId: "", opinion: "" });
const validationRequested = ref(false);
const viewOnly = computed(() => route.query.mode === "view");
const record = computed(() =>
  DEMO_QUALITY_HISTORY.find((item) => item.qcId === route.query.qcId),
);
const missing = computed(() => viewOnly.value && !record.value);
// 初始数据来源由布局决定；模板不感知 mock、路由或未来的真实查询接口。
const initialData = computed(() => ({
  annotationId:
    record.value?.annotationId ?? (viewOnly.value ? "" : "demo-annotation-1"),
  opinion: record.value?.opinion ?? "",
}));

// 数据托管在布局；切换上下文整体替换模型，防止编辑污染历史 mock。
watch(
  initialData,
  (data) => {
    form.value = { ...data };
    validationRequested.value = false;
  },
  { immediate: true },
);

// 查看模式不参与收集；切换模式及卸载时注销旧处理器。
watch(
  [viewOnly, () => props.registerCollector],
  ([readonly, registerCollector], _previous, onCleanup) => {
    if (readonly || !registerCollector) return;
    const unregister = registerCollector("quality-submit", () => {
      validationRequested.value = true;
      const error = validateQcForm(form.value);
      // 校验规则由模板模块提供，布局只负责阻止无效数据进入通信回执。
      if (error) {
        return {
          status: false,
          message: error,
          data: undefined,
        };
      }
      return {
        status: true,
        message: "",
        data: {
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
