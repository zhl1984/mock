<template>
  <div class="scenario-property-form">
    <a-empty
      v-if="values == null"
      :description="$t('scenarioPropertyForm.noActiveObject')"
    />
    <DynamicFormPanel
      v-else-if="schema?.length"
      ref="dynamicForm"
      :schema="schema"
      :values="values"
      :disabled="disabled"
      :theme="theme"
      @change="handleSchemaChange"
    />
    <a-empty
      v-else-if="schema !== undefined"
      :description="$t('scenarioPropertyForm.noConfiguredAttributes')"
    />
    <a-form v-else layout="vertical" :disabled="disabled">
      <a-form-item
        v-for="attribute in attributes"
        :key="attribute.attributeId"
        :class="{
          'spf-item--boolean': attribute.config.valueType === 'BOOLEAN',
        }"
        :label="attribute.attributeName"
        :required="attribute.config.required"
        :validate-status="getError(attribute.attributeId) ? 'error' : undefined"
        :help="getError(attribute.attributeId)"
      >
        <a-input
          v-if="isText(attribute)"
          :value="getValue(attribute) as string"
          :disabled="disabled || attribute.config.readOnly"
          @update:value="(value: string) => handleChange(attribute, value)"
        />
        <a-input-number
          v-else-if="attribute.config.valueType === 'NUMBER'"
          class="scenario-property-form__control"
          :value="toNumber(getValue(attribute))"
          :disabled="disabled || attribute.config.readOnly"
          :min="toNumber(attribute.config.constraint?.min)"
          :max="toNumber(attribute.config.constraint?.max)"
          @change="
            (value: number | string | null) => handleChange(attribute, value)
          "
        />
        <a-radio-group
          v-else-if="attribute.config.valueType === 'BOOLEAN'"
          :value="getValue(attribute)"
          :disabled="disabled || attribute.config.readOnly"
          @update:value="(value: boolean) => handleChange(attribute, value)"
        >
          <a-radio :value="true">{{ $t("scenarioPropertyForm.yes") }}</a-radio>
          <a-radio :value="false">{{ $t("scenarioPropertyForm.no") }}</a-radio>
        </a-radio-group>
        <a-select
          v-else-if="attribute.config.valueType === 'ENUM'"
          class="scenario-property-form__control"
          :value="getSelectValue(attribute)"
          :options="getOptions(attribute)"
          :disabled="disabled || attribute.config.readOnly"
          allow-clear
          @change="(value: unknown) => handleChange(attribute, value)"
        />
        <a-date-picker
          v-else-if="attribute.config.valueType === 'DATE'"
          class="scenario-property-form__control"
          :value="getValue(attribute) as string"
          :disabled="disabled || attribute.config.readOnly"
          value-format="YYYY-MM-DD"
          @change="(value: unknown) => handleChange(attribute, value)"
        />
        <a-textarea
          v-else
          :value="toText(getValue(attribute))"
          :disabled="disabled || attribute.config.readOnly"
          :auto-size="{ minRows: 2, maxRows: 6 }"
          @update:value="(value: string) => handleChange(attribute, value)"
        />
      </a-form-item>
    </a-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from "vue";

import DynamicFormPanel from "@/components/dynamic-form/DynamicFormPanel.vue";
import type { DynamicFormField, DynamicFormTheme } from "@/dynamic-form/types";
import {
  validateSchemaValues,
  type PropertyFormAttribute,
} from "./propertyForm";

const props = withDefaults(
  defineProps<{
    attributes?: PropertyFormAttribute[];
    schema?: DynamicFormField[];
    values?: Record<string, unknown> | null;
    disabled?: boolean;
    theme?: DynamicFormTheme;
  }>(),
  {
    attributes: () => [],
    schema: undefined,
    values: null,
    disabled: false,
    theme: "light",
  },
);

const emit = defineEmits<{
  (event: "change", value: Record<string, unknown>): void;
}>();

const formValues = reactive<Record<string, unknown>>({});
const errors = reactive<Record<number, string>>({});
const dynamicForm = ref<InstanceType<typeof DynamicFormPanel> | null>(null);

/** 桥接旧渲染器字段事件，清空及非法值同样交给父级维护。 */
function handleSchemaChange(field: string, value: unknown) {
  if (props.disabled) return;
  emit("change", { [field]: value });
}

/** 根据父级对象属性值同步表单回显，切换对象时不会沿用旧值。 */
watch(
  () => props.values,
  (values) => {
    Object.keys(formValues).forEach((key) => delete formValues[key]);
    // 对象变更或取消选中后，不保留上一个对象的校验提示。
    Object.keys(errors).forEach((key) => delete errors[Number(key)]);
    Object.assign(formValues, values ?? {});
  },
  { deep: true, immediate: true },
);

/** 判断文本属性是否使用单行输入框。JSON 属性使用多行文本框。 */
function isText(attribute: PropertyFormAttribute): boolean {
  return attribute.config.valueType === "TEXT";
}

/** 读取属性值，优先使用对象当前值，其次使用配置默认值。 */
function getValue(attribute: PropertyFormAttribute): unknown {
  const key = String(attribute.attributeId);
  return formValues[key] ?? attribute.config.defaultValue;
}

/** 枚举选项在属性 constraint 中的配置结构。 */
type AttributeOption = { value: string | number; label: string };

/** 将属性枚举选项转换为 Ant Design Select options。 */
function getOptions(attribute: PropertyFormAttribute) {
  const options = attribute.config.constraint?.options as
    | AttributeOption[]
    | undefined;
  return (options ?? []).map((option) => ({
    value: option.value,
    label: option.label,
  }));
}

/** 读取枚举属性当前值，并收窄为 Select 控件接受的类型。 */
function getSelectValue(attribute: PropertyFormAttribute) {
  return getValue(attribute) as string | number | undefined;
}

/** 将数字输入值转换为控件可接受的数值。 */
function toNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const result = Number(value);
  return Number.isFinite(result) ? result : undefined;
}

/** 将 JSON 或其他复杂值转换为多行文本初始值。 */
function toText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined || value === null) return "";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

/** 校验字段并立即将单字段变化同步给 label-panel。 */
function handleChange(attribute: PropertyFormAttribute, value: unknown) {
  if (props.disabled || attribute.config.readOnly) return;
  const key = String(attribute.attributeId);
  formValues[key] = value;
  errors[attribute.attributeId] = validate(attribute, value);
  emit("change", { [key]: value });
}

/** 执行属性自身的必填、长度和数值范围校验。 */
function validate(attribute: PropertyFormAttribute, value: unknown): string {
  const constraint = attribute.config.constraint;
  if (
    attribute.config.required &&
    (value === undefined || value === null || value === "")
  ) {
    return "此字段不能为空";
  }
  const maxLength = toNumber(constraint?.maxLength);
  if (
    typeof value === "string" &&
    maxLength !== undefined &&
    value.length > maxLength
  ) {
    return `长度不能超过 ${maxLength}`;
  }
  const numberValue = toNumber(value);
  const min = toNumber(constraint?.min);
  if (numberValue !== undefined && min !== undefined && numberValue < min) {
    return `不能小于 ${min}`;
  }
  const max = toNumber(constraint?.max);
  if (numberValue !== undefined && max !== undefined && numberValue > max) {
    return `不能大于 ${max}`;
  }
  return "";
}

/** 返回指定属性的校验提示。 */
function getError(attributeId: number): string | undefined {
  return errors[attributeId] || undefined;
}

/** 提交时复用字段规则校验完整对象；是否展示错误由当前对象决定。 */
function validateValues(
  attributes: PropertyFormAttribute[],
  values: Record<string, unknown>,
  showErrors = false,
) {
  // 旧引擎 validate 仅负责当前表单的错误展示，返回结果使用共享纯函数。
  if (props.schema !== undefined) {
    if (showErrors) dynamicForm.value?.validate();
    return validateSchemaValues(props.schema, values);
  }
  return attributes.flatMap((attribute) => {
    const message = validate(attribute, values[String(attribute.attributeId)]);
    if (showErrors) errors[attribute.attributeId] = message;
    return message ? [{ field: String(attribute.attributeId), message }] : [];
  });
}

defineExpose({ validateValues });
</script>

<style scoped>
.scenario-property-form {
  width: 100%;
  height: 100%;
  overflow: auto;
  padding: 24px;
}

.scenario-property-form__control {
  width: 100%;
}

/* 覆盖垂直表单的布尔字段布局，其余属性继续使用原排版。 */
.spf-item--boolean :deep(.ant-form-item-row) {
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: baseline;
  column-gap: 12px;
}

.spf-item--boolean :deep(.ant-form-item-label) {
  flex: 0 1 auto;
  padding-bottom: 0;
  overflow-wrap: anywhere;
}

.spf-item--boolean :deep(.ant-form-item-control) {
  flex: 1 0 auto;
  width: auto;
}

/* 旧渲染器的默认深色背景不适用于场景浅色主题，背景沿用宿主容器。 */
.scenario-property-form :deep(.dynamic-form-panel) {
  background: transparent;
}
</style>
