<script setup lang="ts">
import { onMounted, ref } from "vue";
import { DownOutlined } from "@ant-design/icons-vue";
import { Switch } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import AnnotationToolPanelShell from "@/views/image-annotation-workbench/components/AnnotationToolPanelShell.vue";
import { medicalWindowPresets, type MedicalWindowPreset } from "../windowing";

const props = defineProps<{
  preset?: MedicalWindowPreset;
  previewEnabled: boolean;
  light: boolean;
  toolsElement?: HTMLElement;
  canvasElement?: HTMLElement;
  anchorElement?: HTMLElement;
}>();
const emit = defineEmits<{
  close: [];
  select: [preset: MedicalWindowPreset];
  preview: [preset?: MedicalWindowPreset];
  "update:previewEnabled": [enabled: boolean];
}>();
const { t } = useI18n();
const open = ref(false);
const trigger = ref<HTMLButtonElement>();

function closeOptions(restoreFocus = false): void {
  open.value = false;
  emit("preview");
  if (restoreFocus) trigger.value?.focus();
}

function toggleOptions(): void {
  if (open.value) closeOptions();
  else open.value = true;
}

function selectPreset(preset: MedicalWindowPreset): void {
  emit("select", preset);
  closeOptions(true);
}

function updatePreview(enabled: boolean): void {
  emit("update:previewEnabled", enabled);
  if (!enabled) emit("preview");
}

function previewPreset(event: PointerEvent, preset: MedicalWindowPreset): void {
  if (props.previewEnabled && event.pointerType !== "touch")
    emit("preview", preset);
}

function escape(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
  if (open.value) closeOptions(true);
  else {
    emit("close");
    props.anchorElement?.focus();
  }
}

onMounted(() => trigger.value?.focus({ preventScroll: true }));
</script>

<template>
  <AnnotationToolPanelShell
    :title="t('medicalWorkbench.windowing.title')"
    :light="light"
    :tools-element="toolsElement"
    :canvas-element="canvasElement"
    :anchor-element="anchorElement"
    @close="emit('close')"
    @keydown.esc="escape"
  >
    <div class="medical-window-control">
      <label class="atp-label" for="medical-window-preset">
        {{ t("medicalWorkbench.windowing.preset") }}
      </label>
      <button
        id="medical-window-preset"
        ref="trigger"
        class="medical-window-trigger"
        type="button"
        :aria-expanded="open"
        aria-controls="medical-window-options"
        @click="toggleOptions"
      >
        <span>{{
          t(`medicalWorkbench.windowing.${preset?.id ?? "custom"}`)
        }}</span>
        <DownOutlined aria-hidden="true" />
      </button>
      <div
        v-show="open"
        id="medical-window-options"
        class="medical-window-options"
        role="group"
        :aria-label="t('medicalWorkbench.windowing.preset')"
      >
        <div class="medical-window-preview">
          <span>{{ t("medicalWorkbench.windowing.preview") }}</span>
          <Switch
            size="small"
            :checked="previewEnabled"
            :aria-label="t('medicalWorkbench.windowing.preview')"
            @update:checked="updatePreview($event === true)"
          />
        </div>
        <button
          v-for="option in medicalWindowPresets"
          :key="option.id"
          class="medical-window-option"
          type="button"
          :aria-pressed="option.id === preset?.id"
          @pointerenter="previewPreset($event, option)"
          @pointerleave="emit('preview')"
          @click="selectPreset(option)"
        >
          <span>{{ t(`medicalWorkbench.windowing.${option.id}`) }}</span>
          <span class="medical-window-values"
            >{{ option.width }} / {{ option.level }}</span
          >
        </button>
      </div>
    </div>
  </AnnotationToolPanelShell>
</template>

<style scoped>
.medical-window-control {
  display: grid;
  gap: 6px;
}
.medical-window-trigger,
.medical-window-preview,
.medical-window-option {
  display: flex;
  min-width: 0;
  min-height: 32px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 10px;
}
.medical-window-trigger,
.medical-window-option {
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-align: left;
}
.medical-window-trigger,
.medical-window-options {
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 6px;
}
.medical-window-trigger:hover,
.medical-window-option:hover {
  background: var(--iaw-hover-bg);
}
.medical-window-trigger:focus-visible,
.medical-window-option:focus-visible {
  outline: 1px solid #1677ff;
  outline-offset: -1px;
}
.medical-window-options {
  overflow: hidden;
}
.medical-window-preview {
  border-bottom: 1px solid var(--iaw-card-border);
}
.medical-window-option {
  width: 100%;
}
.medical-window-option[aria-pressed="true"] {
  color: var(--iaw-tool-blue, #4096ff);
  font-weight: 600;
}
.medical-window-values {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
</style>
