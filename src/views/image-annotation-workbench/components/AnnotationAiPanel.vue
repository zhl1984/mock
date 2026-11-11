<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Button, Select, Slider, message } from "ant-design-vue";
import AnnotationToolPanelShell from "./AnnotationToolPanelShell.vue";
import { useI18n } from "vue-i18n";
import {
  getImageAnnotationAiModels,
  type ImageAnnotationAiModel,
  type ImageAnnotationAiRequest,
} from "@/api/image-annotation-ai";

const props = defineProps<{
  light: boolean;
  disabled: boolean;
  running: boolean;
  contextKey: string;
  toolsElement?: HTMLElement;
  canvasElement?: HTMLElement;
}>();
const emit = defineEmits<{
  openChange: [open: boolean];
  run: [request: ImageAnnotationAiRequest];
}>();
const { t } = useI18n();
const open = ref(false);
const triggerButton = ref<HTMLButtonElement>();
const models = ref<ImageAnnotationAiModel[]>([]);
const modelId = ref<string>();
const confidence = ref(0.5);
const loadingModels = ref(false);
const confidenceText = computed(() => confidence.value.toFixed(2));
const options = computed(() =>
  models.value.map((model) => ({ label: model.name, value: model.id })),
);
const cannotRun = computed(
  () =>
    props.disabled || props.running || loadingModels.value || !modelId.value,
);
let requestVersion = 0;

/** 每次打开刷新可用模型；关闭和卸载后忽略迟到请求，保留本次已选择的配置。 */
async function handleOpenChange(value: boolean): Promise<void> {
  open.value = value && !props.disabled;
  emit("openChange", open.value);
  const version = ++requestVersion;
  if (!open.value) {
    loadingModels.value = false;
    return;
  }
  loadingModels.value = true;
  try {
    const available = await getImageAnnotationAiModels();
    if (version !== requestVersion) return;
    models.value = available;
    if (!available.some((model) => model.id === modelId.value))
      modelId.value = available[0]?.id;
  } catch {
    // 模型加载失败不保留过期可运行列表，重开面板可重新获取。
    if (version === requestVersion) {
      models.value = [];
      modelId.value = undefined;
      message.error(t("imageAnnotationAi.modelsFailed"));
    }
  } finally {
    if (version === requestVersion) loadingModels.value = false;
  }
}

/** 重置仅恢复推理配置，不能删除画布中已存在的标注。 */
function handleReset(): void {
  modelId.value = models.value[0]?.id;
  confidence.value = 0.5;
}
/** 把当前配置交给工作台运行，统一管理数据写入、忙碌和样本隔离。 */
function handleRun(): void {
  if (!cannotRun.value && modelId.value)
    emit("run", { modelId: modelId.value, confidence: confidence.value });
}
/** 弹窗内部优先处理 Esc，不把关闭配置误传成删除焦点。 */
function handleKeydown(event: KeyboardEvent): void {
  if (open.value && event.key === "Escape" && !event.isComposing) {
    event.preventDefault();
    event.stopPropagation();
    void handleOpenChange(false);
  }
}
/** Select 浮层留在当前卡片内，选择模型时不关闭配置。 */
function popupContainer(trigger: HTMLElement): HTMLElement {
  return trigger.closest<HTMLElement>(".annotation-tool-panel") ?? trigger;
}
watch(
  () => props.contextKey,
  () => void handleOpenChange(false),
);
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) void handleOpenChange(false);
  },
);
onMounted(() => document.addEventListener("keydown", handleKeydown, true));
onBeforeUnmount(() => {
  document.removeEventListener("keydown", handleKeydown, true);
  requestVersion++;
});
</script>

<template>
  <div class="annotation-ai-panel" :class="{ 'aip--light': light }">
    <button
      ref="triggerButton"
      type="button"
      class="aip-trigger"
      :class="{ 'iaw-tool--active': open }"
      :title="t('imageAnnotationAi.title')"
      :aria-label="t('imageAnnotationAi.title')"
      :aria-expanded="open"
      aria-haspopup="dialog"
      :disabled="disabled"
      @click="handleOpenChange(!open)"
    >
      <span class="aip-icon" aria-hidden="true">AI</span>
    </button>
    <Teleport v-if="open && canvasElement" :to="canvasElement">
      <AnnotationToolPanelShell
        class="aip-panel"
        :title="t('imageAnnotationAi.title')"
        :light="light"
        :tools-element="toolsElement"
        :canvas-element="canvasElement"
        :anchor-element="triggerButton"
        @close="handleOpenChange(false)"
      >
        <label class="atp-label" for="aip-model">{{
          t("imageAnnotationAi.model")
        }}</label>
        <Select
          id="aip-model"
          v-model:value="modelId"
          class="atp-select font-sm"
          :aria-label="t('imageAnnotationAi.model')"
          :options="options"
          :loading="loadingModels"
          :disabled="running || loadingModels"
          :placeholder="t('imageAnnotationAi.modelPlaceholder')"
          :get-popup-container="popupContainer"
        />
        <div
          class="annotation-slider-row annotation-slider-row--peer font-sm"
          :class="{ 'annotation-slider-row--light': light }"
        >
          <label id="aip-confidence-label">{{
            t("imageAnnotationAi.confidence")
          }}</label>
          <Slider
            id="aip-confidence"
            v-model:value="confidence"
            aria-labelledby="aip-confidence-label"
            :aria-label-for-handle="t('imageAnnotationAi.confidence')"
            :min="0"
            :max="1"
            :step="0.01"
            :disabled="running"
          />
          <output>{{ confidenceText }}</output>
        </div>
        <footer class="aip-actions">
          <Button :disabled="running || loadingModels" @click="handleReset">{{
            t("imageAnnotationAi.reset")
          }}</Button>
          <Button
            type="primary"
            :loading="running"
            :disabled="cannotRun"
            @click="handleRun"
            >{{ t("imageAnnotationAi.run") }}</Button
          >
        </footer>
      </AnnotationToolPanelShell>
    </Teleport>
  </div>
</template>

<style scoped lang="less">
@import "../annotation-slider.less";
.annotation-ai-panel {
  flex-shrink: 0;
}
.aip-trigger {
  display: grid;
  width: 36px;
  height: 36px;
  padding: 0;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--iaw-tool-text, #a7b5c9);
  cursor: pointer;
}
.aip-trigger:hover:not(:disabled),
.aip-trigger:focus-visible {
  border-color: #1e3b5d;
  background: #101c2d;
  color: var(--iaw-text-hover, #eef4ff);
}
.aip-trigger.iaw-tool--active {
  border-color: #2f72f6;
  background: #2f72f6;
  color: #fff;
}
.aip-trigger:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.aip--light .aip-trigger {
  color: var(--iaw-light-text-muted, #8c8c8c);
}
.aip--light .aip-trigger:hover:not(:disabled),
.aip--light .aip-trigger:focus-visible,
.aip--light .aip-trigger.iaw-tool--active {
  border-color: var(--dm-primary, #1677ff);
  background: var(--dm-primary-bg, #e6f4ff);
  color: var(--dm-primary, #1677ff);
}
.aip-icon {
  font-size: 15px;
  font-weight: 700;
  line-height: 1;
}
.aip-actions {
  --aip-button-bg: var(--iaw-input-bg, #111c2d);
  --aip-button-border: var(--iaw-control-border, #2a405d);
  --aip-button-text: var(--iaw-text, #dce6f5);
  --aip-button-disabled: var(--iaw-text-disabled, #4f5d72);
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.aip-actions :deep(.ant-btn) {
  height: 30px;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 400;
  border-color: var(--aip-button-border);
  background: var(--aip-button-bg);
  color: var(--aip-button-text);
  box-shadow: none;
}
/* 工作台独立切换主题，按钮配色不能依赖主平台当前的浅色算法。 */
.aip-panel.atp--light .aip-actions {
  --aip-button-bg: #fff;
  --aip-button-border: var(--dm-border, #d9d9d9);
  --aip-button-text: var(--dm-text, #262626);
  --aip-button-disabled: #bfbfbf;
}
.aip-actions :deep(.ant-btn-primary) {
  border-color: #1677ff;
  background: #1677ff;
  color: #fff;
}
.aip-actions :deep(.ant-btn:hover:not(:disabled)) {
  border-color: #4096ff;
  color: #4096ff;
}
.aip-actions :deep(.ant-btn-primary:hover:not(:disabled)) {
  background: #4096ff;
  color: #fff;
}
.aip-actions :deep(.ant-btn:disabled) {
  border-color: var(--aip-button-border);
  background: var(--aip-button-bg);
  color: var(--aip-button-disabled);
  cursor: not-allowed;
}
</style>
