<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { useI18n } from "vue-i18n";
import type {
  AttributeValue,
  AttributeValues,
  WorkbenchAttribute,
  WorkbenchLabel,
} from "@/api/embodied-annotation-workbench/template";
import {
  getAttributeDefaults,
  isAttributeValue,
  validateTemplateAttributes,
} from "@/api/embodied-annotation-workbench/template-values";

const props = withDefaults(
  defineProps<{
    label: WorkbenchLabel;
    values?: AttributeValues;
    locked?: boolean;
    fieldPrefix?: string;
    issues?: { field?: string; message: string }[];
    showValidation?: boolean;
  }>(),
  {
    values: () => ({}),
    locked: false,
    fieldPrefix: "",
    issues: () => [],
    showValidation: true,
  },
);
const emit = defineEmits<{
  update: [attributeId: string, value: AttributeValue];
  invalidDraft: [attributeId: string, invalid: boolean];
}>();
const { t } = useI18n();
const prefix = "embodiedWorkbench.nextUi.attributes";
const instanceId = useId();
// Preserve JSON source text during editing, including valid string scalar values.
const jsonDrafts = ref<
  Record<string, { text: string; value: AttributeValue; invalid: boolean }>
>({});
// Defaults fill absent keys only. Explicit undefined represents a cleared field.
const effectiveValues = computed(() => ({
  ...getAttributeDefaults(props.label),
  ...props.values,
}));
// The shared validator retains false/0 and owns all schema validation rules.
const errors = computed(() =>
  props.showValidation
    ? [
        ...validateTemplateAttributes(props.label, effectiveValues.value),
        ...props.issues,
      ]
    : [],
);
const fields = computed(() =>
  props.label.attributes
    .filter((attribute) => attribute.displayName.trim())
    .map((attribute) => {
      const value = effectiveValues.value[attribute.id];
      const draft = jsonDrafts.value[attribute.id];
      const currentDraft =
        draft && JSON.stringify(draft.value) === JSON.stringify(value)
          ? draft
          : undefined;
      const messages = errors.value
        .filter(
          (issue) =>
            issue.field === attribute.id ||
            issue.field === `attribute:${attribute.id}`,
        )
        .map((issue) => issue.message);
      if (props.showValidation && currentDraft?.invalid)
        messages.push(t(`${prefix}.invalidJson`));
      return {
        ...attribute,
        fieldId: `${props.fieldPrefix}${attribute.id}`,
        controlId: `${instanceId}-${props.label.id}-${attribute.id}`,
        disabled: props.locked || attribute.readonly,
        status: messages.length ? ("error" as const) : undefined,
        errors: [...new Set(messages)],
        text: typeof value === "string" ? value : "",
        number: typeof value === "number" ? value : undefined,
        boolean: typeof value === "boolean" ? String(value) : undefined,
        enum: typeof value === "string" ? value : undefined,
        multiple: Array.isArray(value)
          ? value.filter((item): item is string => typeof item === "string")
          : [],
        json: currentDraft?.text ?? formatJson(value),
        options: attribute.children.map((option) => ({
          value: option.value,
          label: option.displayName,
        })),
        // Adapters keep event coercion out of the template and never mutate props.
        update: (input: unknown) => handleUpdate(attribute, input),
      };
    }),
);
const booleanOptions = computed(() => [
  { value: "true", label: t(`${prefix}.yes`) },
  { value: "false", label: t(`${prefix}.no`) },
]);

/**
 * Display structured JSON while keeping invalid draft strings editable.
 * Existing string drafts remain visible; objects and arrays use readable JSON indentation.
 */
function formatJson(value: AttributeValue): string {
  if (typeof value === "string") return value;
  return value === undefined ? "" : JSON.stringify(value, null, 2);
}
/**
 * Preserve incomplete JSON as text so the validator can report it without data loss.
 * Valid JSON is emitted as recursive typed values, including false, zero and scalar strings.
 * Invalid source text remains editable and receives a local parse error until corrected.
 */
function parseJson(attributeId: string, text: string): AttributeValue {
  let value: AttributeValue = undefined;
  let invalid = false;
  // An empty JSON control clears the answer instead of inserting an empty string.
  if (text.trim()) {
    try {
      const parsed: unknown = JSON.parse(text);
      value = isAttributeValue(parsed) ? parsed : text;
      invalid = !isAttributeValue(parsed);
    } catch {
      // Invalid JSON is a recoverable editing state, not a discarded change.
      value = text;
      invalid = true;
    }
  }
  jsonDrafts.value[attributeId] = { text, value, invalid };
  // The parent must block persistence while this raw JSON draft is invalid.
  emit("invalidDraft", attributeId, invalid);
  return value;
}
/**
 * Enforce readonly, enum membership and primitive types at the event boundary.
 * Empty numeric and single-select controls clear to undefined rather than fabricating values.
 * Enum arrays are copied and deduplicated, so child controls cannot mutate parent answers.
 */
function handleUpdate(attribute: WorkbenchAttribute, input: unknown): void {
  if (props.locked || attribute.readonly) return;
  let value: AttributeValue;
  if (attribute.type === "number") {
    if (input === null || input === undefined || input === "")
      value = undefined;
    else if (typeof input === "number" && Number.isFinite(input)) value = input;
    else return;
  } else if (attribute.type === "boolean") {
    if (input === undefined) value = undefined;
    else if (input === "true" || input === "false") value = input === "true";
    else return;
  } else if (attribute.type === "enum") {
    // Only configured choices may be submitted, including each multi-select item.
    const allowed = new Set(attribute.children.map((option) => option.value));
    if (attribute.optionsMultiple) {
      if (
        !Array.isArray(input) ||
        !input.every((item) => typeof item === "string" && allowed.has(item))
      )
        return;
      value = [...new Set<string>(input)];
    } else if (
      input === undefined ||
      (typeof input === "string" && allowed.has(input))
    )
      value = input;
    else return;
  } else {
    if (typeof input !== "string") return;
    value = attribute.type === "json" ? parseJson(attribute.id, input) : input;
  }
  emit("update", attribute.id, value);
}
</script>

<template>
  <div class="template-attributes flex-column gap-16">
    <div
      v-for="field in fields"
      :key="field.id"
      class="ta-field flex-column gap-6"
      :data-field="field.fieldId"
      :data-attribute-id="field.id"
      tabindex="-1"
    >
      <label
        :id="`${field.controlId}-label`"
        :for="field.controlId"
        class="flex-between gap-8"
      >
        <span
          >{{ field.displayName
          }}<span v-if="field.required" class="ta-required" aria-hidden="true">
            *</span
          ></span
        >
        <span class="ta-hint font-base">{{
          field.readonly ? t(`${prefix}.readonly`) : field.unit
        }}</span>
      </label>
      <a-checkbox-group
        v-if="field.type === 'enum' && field.optionsMultiple"
        :id="field.controlId"
        class="flex flex-wrap gap-8"
        :value="field.multiple"
        :options="field.options"
        :disabled="field.disabled"
        :aria-labelledby="`${field.controlId}-label`"
        :aria-required="field.required"
        @update:value="field.update"
      />
      <a-select
        v-else-if="field.type === 'enum'"
        :id="field.controlId"
        :value="field.enum"
        :options="field.options"
        :disabled="field.disabled"
        :status="field.status"
        :placeholder="t(`${prefix}.select`)"
        :aria-required="field.required"
        allow-clear
        @update:value="field.update"
      />
      <a-select
        v-else-if="field.type === 'boolean'"
        :id="field.controlId"
        :value="field.boolean"
        :options="booleanOptions"
        :disabled="field.disabled"
        :status="field.status"
        :placeholder="t(`${prefix}.select`)"
        :aria-required="field.required"
        allow-clear
        @update:value="field.update"
      />
      <a-input-number
        v-else-if="field.type === 'number'"
        :id="field.controlId"
        class="w-full"
        :value="field.number"
        :min="field.min"
        :max="field.max"
        :disabled="field.disabled"
        :status="field.status"
        :aria-required="field.required"
        @update:value="field.update"
      />
      <a-textarea
        v-else-if="field.type === 'json'"
        :id="field.controlId"
        class="ta-json"
        :value="field.json"
        :rows="3"
        :disabled="field.disabled"
        :status="field.status"
        :placeholder="t(`${prefix}.jsonPlaceholder`)"
        :aria-required="field.required"
        @update:value="field.update"
      />
      <a-input
        v-else
        :id="field.controlId"
        :type="field.type === 'date' ? 'date' : 'text'"
        :value="field.text"
        :disabled="field.disabled"
        :status="field.status"
        :aria-required="field.required"
        @update:value="field.update"
      />
      <span
        v-for="message in field.errors"
        :key="message"
        class="ta-error font-base"
        role="alert"
        >{{ message }}</span
      >
    </div>
  </div>
</template>

<style scoped>
.template-attributes {
  min-width: 0;
}
.ta-field > label {
  font-weight: 600;
}
.ta-hint {
  color: var(--dm-text-3);
  font-weight: 400;
}
.ta-error,
.ta-required {
  color: var(--dm-error);
}
.ta-json {
  font-family: monospace;
}
</style>
