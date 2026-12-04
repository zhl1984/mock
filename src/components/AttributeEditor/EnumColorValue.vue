<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ value: string; disabled: boolean }>();
const emit = defineEmits<{ "update:value": [value: string] }>();
const { t } = useI18n();
const textValue = ref(props.value);
const picker = ref<HTMLInputElement | null>(null);
const hexColor = /^#?([0-9a-f]{6})$/i;
const swatchColor = computed(() => {
  const match = hexColor.exec(props.value);
  return match ? `#${match[1]}` : "#000000";
});

watch(
  () => props.value,
  (value) => (textValue.value = value),
);

/** Commit complete RGB values while allowing partial text during typing. */
function handleText(value: string): void {
  textValue.value = value;
  const match = hexColor.exec(value);
  if (match) emit("update:value", `#${match[1]!.toLowerCase()}`);
}

/** Discard an incomplete edit when leaving the field. */
function restoreColor(): void {
  textValue.value = props.value;
}

/** Update the text and swatch together when the native picker changes. */
function handlePicker(event: Event): void {
  if (event.target instanceof HTMLInputElement) handleText(event.target.value);
}
</script>

<template>
  <a-input
    :value="textValue"
    :disabled="disabled"
    :maxlength="7"
    :aria-label="t('genericRules.optionValue')"
    placeholder="#RRGGBB"
    @update:value="handleText"
    @blur="restoreColor"
  >
    <template #suffix>
      <span class="enum-color-value">
        <button
          type="button"
          class="ecv-swatch"
          :style="{ backgroundColor: value ? swatchColor : undefined }"
          :disabled="disabled"
          :aria-label="t('labelManagement.editor.dynamicLine.pickColor')"
          @click="picker?.click()"
        />
        <input
          ref="picker"
          type="color"
          class="ecv-picker"
          :value="swatchColor"
          :disabled="disabled"
          tabindex="-1"
          aria-hidden="true"
          @input="handlePicker"
        />
      </span>
    </template>
  </a-input>
</template>

<style scoped>
.enum-color-value {
  position: relative;
  display: inline-flex;
}
.ecv-swatch {
  width: 16px;
  height: 16px;
  padding: 0;
  border: 1px solid var(--dm-border);
  border-radius: 3px;
  cursor: pointer;
}
.ecv-picker {
  position: absolute;
  inset: 0;
  width: 16px;
  height: 16px;
  padding: 0;
  opacity: 0;
  pointer-events: none;
}
</style>
