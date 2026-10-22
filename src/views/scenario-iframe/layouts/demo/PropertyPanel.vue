<template>
  <section class="demo-property-panel">
    <component
      :is="propertyComponent"
      ref="form"
      :attributes="attributes"
      :values="values"
      v-bind="templateProps"
      @change="handleChange"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { useThemeStore } from "@/stores/theme";
import type { DynamicFormField, DynamicFormTheme } from "@/dynamic-form/types";
import DemoPropertyForm from "./templates/PropertyForm.vue";
import TemplatePropertyForm from "@/views/scenario-iframe/templates/PropertyForm.vue";
import type { DemoLabelAttribute } from "@/views/scenario-iframe/layouts/demo/types";
import type { ScenarioLayoutMessageProps } from "../../type";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  (event: "property-ready", payload: object): void;
  (
    event: "property-change",
    payload: { objectId: string | number; values: Record<string, unknown> },
  ): void;
}>();
const attributes = ref<DemoLabelAttribute[]>([]);
const schema = ref<DynamicFormField[] | undefined>();
const values = ref<Record<string, unknown> | null>(null);
const objectId = ref<string | number | null>(null);
const form = ref<{
  validateValues: (
    attributes: DemoLabelAttribute[],
    values: Record<string, unknown>,
    showErrors: boolean,
  ) => unknown;
} | null>(null);
const route = useRoute();
const theme = useThemeStore();

/** 选择器仅作用于 Demo 布局，未指定或未知参数仍使用原 Demo 表单。 */
const useTemplates = ref(route.query.propertyForm === "templates");
const propertyComponent = computed(() =>
  useTemplates.value ? TemplatePropertyForm : DemoPropertyForm,
);
/** 只向新模板传递扩展契约，避免给原 Demo 透传 DOM 属性。 */
const templateProps = computed(() =>
  useTemplates.value
    ? {
        schema: schema.value,
        disabled: route.query.mode === "view" || route.query.mode === "quality",
        theme: (theme.isDark ? "dark" : "light") as DynamicFormTheme,
      }
    : {},
);

/** 标签面板决定当前对象与字段；无对象时清空，避免沿用上个对象的输入。 */
const unregister = props.registerMessageHandler?.((message) => {
  // 在现有窗口内换组件，避免销毁 iframe 时丢弃尚未中继的输入消息。
  if (
    message.source === "scenario" &&
    message.type === "PROPERTY_FORM_SWITCH"
  ) {
    const selection = (
      message.payload as { propertyForm?: unknown } | undefined
    )?.propertyForm;
    if (selection === "demo" || selection === "templates")
      useTemplates.value = selection === "templates";
    return;
  }
  if (message.source !== "label" || message.type !== "PROPERTY_OBJECT_SYNC")
    return;
  const payload = message.payload as
    | {
        objectId: string | number | null;
        attributes: DemoLabelAttribute[];
        schema?: DynamicFormField[];
        values: Record<string, unknown> | null;
        showErrors?: boolean;
      }
    | undefined;
  if (!payload || !Array.isArray(payload.attributes)) return;
  objectId.value = payload.objectId;
  attributes.value = payload.attributes;
  schema.value = payload.schema;
  values.value = payload.values;
  if (payload.showErrors && payload.values) {
    void nextTick(() =>
      form.value?.validateValues(payload.attributes, payload.values!, true),
    );
  }
});

/** 回传时携带编辑对象，标签按 ID 合并，不依赖对方当前选择。 */
function handleChange(changes: Record<string, unknown>) {
  if (objectId.value === null) return;
  // 输入先更新当前展示快照，快速换组件时无需等待 label 的往返消息。
  values.value = { ...values.value, ...changes };
  emit("property-change", { objectId: objectId.value, values: changes });
}

onMounted(() => emit("property-ready", {}));
onBeforeUnmount(() => unregister?.());
</script>

<style scoped>
.demo-property-panel {
  height: 100%;
  overflow: auto;
}
</style>
