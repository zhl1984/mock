<script setup lang="ts">
import { computed } from "vue";
import type { NodeConfig, Parameter, PropertyField } from "../workflow";
import { useText } from "../useText";
const props = defineProps<{
  fields: PropertyField[];
  config: NodeConfig;
  disabled: boolean;
}>();
const emit = defineEmits<{ change: [key: string, value: Parameter] }>();
const { tr } = useText();
// 提前转换模板所需值，避免在模板内进行联合类型断言。
const items = computed(() =>
  props.fields.map((field) => {
    const value = props.config[field.key];
    return {
      ...field,
      numberValue: typeof value === "number" ? value : undefined,
      textValue: typeof value === "string" ? value : "",
      checked: value === true,
      selectValue: Array.isArray(value) ? value : String(value ?? ""),
      choices: field.options?.map((option) => ({
        value: option,
        label: field.localized ? tr(option) : option,
      })),
    };
  }),
);
/** 原生表单值转为明确参数类型，空数字以空字符串保留供校验。 */
function change(key: string, value: unknown): void {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    Array.isArray(value)
  )
    emit("change", key, value as Parameter);
  else emit("change", key, "");
}
</script>
<template>
  <a-form
    class="workbench-node-properties"
    layout="vertical"
    :disabled="disabled"
  >
    <a-form-item
      v-for="field in items"
      :key="field.key"
      :label="tr(field.label)"
    >
      <a-input-number
        v-if="field.type === 'number'"
        :value="field.numberValue"
        :min="field.min"
        :max="field.max"
        :step="field.step"
        :aria-label="tr(field.label)"
        style="width: 100%"
        @update:value="change(field.key, $event)"
      />
      <a-switch
        v-else-if="field.type === 'switch'"
        :checked="field.checked"
        :aria-label="tr(field.label)"
        @update:checked="change(field.key, $event)"
      />
      <a-select
        v-else-if="field.choices"
        :value="field.selectValue"
        :mode="field.type === 'multi' ? 'multiple' : undefined"
        :options="field.choices"
        :aria-label="tr(field.label)"
        @update:value="change(field.key, $event)"
      />
      <a-input
        v-else
        :value="field.textValue"
        :aria-label="tr(field.label)"
        @update:value="change(field.key, $event)"
      />
    </a-form-item>
  </a-form>
</template>

<style scoped>
.workbench-node-properties :deep(.ant-form-item) {
  margin-bottom: 16px;
}
.workbench-node-properties :deep(.ant-form-item-label) {
  padding-bottom: 6px;
}
.workbench-node-properties :deep(.ant-form-item-label > label) {
  color: var(--dm-text);
  font-weight: 600;
}
</style>
