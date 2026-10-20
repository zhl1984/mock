<template>
  <a-alert message="Demo 模拟数据，不调用保存接口" type="info" />
  <a-empty v-if="missing" description="未找到质检消息" />
  <DemoQcForm
    v-else
    ref="formRef"
    :initial-data="initialData"
    :view-only="viewOnly"
  />
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import DemoQcForm from "./templates/QcForm.vue";
import { DEMO_QUALITY_HISTORY } from "./mock";
import type { ScenarioLayoutMessageProps } from "../../type";
// 显式接收管理器的通信属性，避免未使用的字段进入多根节点的 $attrs。
const props = defineProps<Partial<ScenarioLayoutMessageProps>>();
const route = useRoute();
const formRef = ref<InstanceType<typeof DemoQcForm> | null>(null);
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

// 查看模式不参与收集；切换模式及卸载时注销旧处理器。
watch(
  [viewOnly, () => props.registerCollector],
  ([readonly, registerCollector], _previous, onCleanup) => {
    if (readonly || !registerCollector) return;
    const unregister = registerCollector("quality-submit", () => {
      // 尚未挂载时返回明确错误，避免将空表单当作校验成功。
      if (!formRef.value) {
        return {
          valid: false,
          errors: [{ field: "form", message: "质检表单尚未就绪" }],
        };
      }
      return formRef.value.collectData();
    });
    onCleanup(unregister);
  },
  { immediate: true },
);
</script>
