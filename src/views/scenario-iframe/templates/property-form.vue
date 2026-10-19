<template>
  <DynamicFormPanel
    class="scenario-property-form"
    :schema="schema"
    :values="values"
    :theme="theme"
    @change="handleChange"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";

import DynamicFormPanel from "@/components/dynamic-form/DynamicFormPanel.vue";
import { useThemeStore } from "@/stores/theme";
import type {
  DynamicFormField,
  DynamicFormOption,
  DynamicFormTheme,
} from "@/dynamic-form/types";

import type { ScenarioTaskLabelAttribute } from "@/views/scenario-iframe/api";

const props = withDefaults(
  defineProps<{
    attributes?: ScenarioTaskLabelAttribute[];
    values?: Record<string, unknown>;
  }>(),
  { attributes: () => [], values: () => ({}) },
);

const emit = defineEmits<{
  (event: "change", value: Record<string, unknown>): void;
}>();

const themeStore = useThemeStore();
const theme = computed<DynamicFormTheme>(() =>
  themeStore.isDark ? "dark" : "light",
);

/** 将标签属性配置转换为项目动态表单可识别的字段定义。 */
const schema = computed<DynamicFormField[]>(() =>
  props.attributes.map((attribute) => ({
    id: String(attribute.attributeId),
    name: attribute.attributeName,
    label: attribute.attributeName,
    type: toDynamicFieldType(attribute.config.valueType),
    required: attribute.config.required,
    readOnly: attribute.config.readOnly,
    options: toDynamicFormOptions(attribute.config.constraint?.options),
    minValue: toDynamicFormBoundary(attribute.config.constraint?.min),
    maxValue: toDynamicFormBoundary(attribute.config.constraint?.max),
    description: attribute.attributeDescription ?? undefined,
    value: attribute.config.defaultValue,
  })),
);

/** 将接口枚举约束安全转换为动态表单选项，忽略不完整的服务端数据。 */
function toDynamicFormOptions(value: unknown): DynamicFormOption[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const options = value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const option = item as { value?: unknown; label?: unknown };
    return typeof option.label === "string"
      ? [{ value: option.value, label: option.label }]
      : [];
  });
  return options.length > 0 ? options : undefined;
}

/** 只允许动态表单支持的数字或字符串边界进入 schema。 */
function toDynamicFormBoundary(
  value: unknown,
): number | string | null | undefined {
  return typeof value === "number" ||
    typeof value === "string" ||
    value === null
    ? value
    : undefined;
}

/** 将接口值类型映射为动态表单支持的最接近控件类型。 */
function toDynamicFieldType(valueType: string): DynamicFormField["type"] {
  const typeMap: Record<string, DynamicFormField["type"]> = {
    NUMBER: "NUMBER",
    DATE: "DATE",
    BOOLEAN: "BOOLEAN",
    ENUM: "DROPDOWN",
    TEXT: "TEXT",
    JSON: "TEXT",
  };
  return typeMap[valueType] ?? "TEXT";
}

/** 将动态表单字段变化转换为对象 form 可合并的键值对。 */
function handleChange(name: string, value: unknown) {
  emit("change", { [name]: value });
}
</script>

<style scoped>
.scenario-property-form {
  width: 100%;
  height: 100%;
}
</style>
