<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { LabelEditorAttribute } from "./types";
const props = withDefaults(
  defineProps<{
    modelValue: LabelEditorAttribute;
    readonly?: boolean;
    extraConstraints?: boolean;
  }>(),
  { readonly: false, extraConstraints: false },
);
const emit = defineEmits<{
  "update:modelValue": [value: LabelEditorAttribute];
}>();
const { t } = useI18n();
const type = computed(() => props.modelValue.type);
// 对各原生控件收窄默认值类型，保留0、false与空值的区别。
const text = computed(() =>
  typeof props.modelValue.defaultValue === "string"
    ? props.modelValue.defaultValue
    : "",
);
const number = computed(() =>
  typeof props.modelValue.defaultValue === "number"
    ? props.modelValue.defaultValue
    : undefined,
);
const boolean = computed(() =>
  typeof props.modelValue.defaultValue === "boolean"
    ? String(props.modelValue.defaultValue)
    : undefined,
);
const booleanOptions = computed(() => [
  { value: "true", label: t("genericRules.yes") },
  { value: "false", label: t("genericRules.no") },
]);
const numericFields = computed(() =>
  (type.value === "number"
    ? (["min", "max"] as const)
    : (["maxLength"] as const)
  ).map((key) => ({
    key,
    label: t(`genericRules.config.${key}`),
    value: props.modelValue[key],
    change: (value: unknown) => handleNumber(key, value),
  })),
);
const dateFields = computed(() =>
  (["minDate", "maxDate"] as const).map((key) => ({
    key,
    label: t(`genericRules.config.${key}`),
    value: props.modelValue[key],
    change: (value: unknown) => handleDate(key, value),
  })),
);
/** 独立配置补丁不能改写父层props；展开与收起不产生业务变更。 */
function update(patch: Partial<LabelEditorAttribute>): void {
  if (!props.readonly)
    emit("update:modelValue", { ...props.modelValue, ...patch });
}
/** 数值清空无默认值，0是有效值，范围保存时统一校验。 */
function handleNumber(
  key: "defaultValue" | "min" | "max" | "maxLength",
  value: unknown,
): void {
  update({
    [key]:
      typeof value === "number" && Number.isFinite(value) ? value : undefined,
  });
}
/** 文本默认值保持原文；JSON与模板一致不提供默认值配置。 */
function handleText(value: string): void {
  update({ defaultValue: value });
}
/** 日期只保存YYYY-MM-DD字符串，清空不填充当前日期。 */
function handleDate(
  key: "defaultValue" | "minDate" | "maxDate",
  value: unknown,
): void {
  update({ [key]: typeof value === "string" && value ? value : undefined });
}
/** 布尔false不能当成空值或文本false。 */
function handleBoolean(value: unknown): void {
  update({
    defaultValue:
      value === "true" ? true : value === "false" ? false : undefined,
  });
}
/** 单位是展示说明，不进行换算或修改数值。 */
function handleUnit(value: string): void {
  update({ unit: value });
}
/** 具名事件适配保持模板内只有简单数据绑定。 */
function handleDefaultNumber(value: unknown): void {
  handleNumber("defaultValue", value);
}
/** 默认日期沿用同一配置入口，保证查看态保护。 */
function handleDefaultDate(value: unknown): void {
  handleDate("defaultValue", value);
}
</script>
<template>
  <p v-if="type === 'json'" class="avc-hint">
    {{ t("genericRules.config.jsonHint") }}
  </p>
  <div
    v-else
    class="attribute-value-config label-editor-value-grid items-center flex-wrap gap-12"
  >
    <label class="avc-field label-editor-value-field items-center gap-8"
      ><span>{{ t("genericRules.config.defaultValue") }}</span>
      <a-input-number
        v-if="type === 'number'"
        :value="number"
        :disabled="readonly"
        class="label-editor-default-value"
        :aria-label="t('genericRules.config.defaultValue')"
        @change="handleDefaultNumber"
      />
      <a-date-picker
        v-else-if="type === 'date'"
        :value="text || undefined"
        :disabled="readonly"
        value-format="YYYY-MM-DD"
        class="label-editor-default-value"
        :aria-label="t('genericRules.config.defaultValue')"
        @change="handleDefaultDate"
      />
      <a-select
        v-else-if="type === 'boolean'"
        :value="boolean"
        :options="booleanOptions"
        allow-clear
        :disabled="readonly"
        class="label-editor-default-value"
        :aria-label="t('genericRules.config.defaultValue')"
        @change="handleBoolean"
      />
      <a-input
        v-else
        :value="text"
        :disabled="readonly"
        class="label-editor-default-value"
        :aria-label="t('genericRules.config.defaultValue')"
        @update:value="handleText"
      />
    </label>
    <template v-if="type === 'number' || (extraConstraints && type === 'text')">
      <label
        v-for="field in numericFields"
        :key="field.key"
        class="avc-field label-editor-value-field items-center gap-8"
        ><span>{{ field.label }}</span
        ><a-input-number
          :value="field.value"
          :disabled="readonly"
          :aria-label="field.label"
          @change="field.change"
      /></label>
    </template>
    <label
      v-if="type === 'number'"
      class="avc-field label-editor-value-field items-center gap-8"
      ><span>{{ t("genericRules.config.unit") }}</span
      ><a-input
        :value="modelValue.unit"
        :disabled="readonly"
        :aria-label="t('genericRules.config.unit')"
        @update:value="handleUnit"
    /></label>
    <template v-if="extraConstraints && type === 'date'">
      <label
        v-for="field in dateFields"
        :key="field.key"
        class="avc-field label-editor-value-field items-center gap-8"
        ><span>{{ field.label }}</span
        ><a-date-picker
          :value="field.value"
          :disabled="readonly"
          value-format="YYYY-MM-DD"
          :aria-label="field.label"
          @change="field.change"
      /></label>
    </template>
  </div>
</template>
<style scoped>
.attribute-value-config {
  display: flex;
}
.avc-field {
  white-space: nowrap;
  flex: 0 0 auto;
  color: var(--dm-text-2);
}
.avc-field :deep(.ant-input-number),
.avc-field :deep(.ant-input),
.avc-field :deep(.ant-picker),
.avc-field :deep(.ant-select) {
  width: 130px;
  flex-shrink: 0;
}
.avc-hint {
  margin: 0;
  color: var(--dm-text-3);
}
</style>
