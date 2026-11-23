<script setup lang="ts">
import { ref } from "vue";
import {
  Button,
  RadioButton,
  RadioGroup,
  Select,
  Slider,
  Switch,
} from "ant-design-vue";
import { useI18n } from "vue-i18n";
import AnnotationToolPanelShell from "./AnnotationToolPanelShell.vue";
import AnnotationAiRegion from "./AnnotationAiRegion.vue";
import AnnotationAiMappings from "./AnnotationAiMappings.vue";
import AnnotationAiCanvasInput from "./AnnotationAiCanvasInput.vue";
import {
  useAiAnnotationPanel,
  type AiAnnotationPanelProps,
} from "../useAiAnnotationPanel";
import type { ImageAnnotationAssistanceRequest } from "@/api/image-annotation-assistance";
const props = defineProps<AiAnnotationPanelProps>();
const emit = defineEmits<{
  openChange: [open: boolean];
  run: [request: ImageAnnotationAssistanceRequest];
}>();
const { t } = useI18n();
const triggerButton = ref<HTMLButtonElement>();
const {
  open,
  tab,
  projectLabels,
  selectedLabelIds,
  toggleProjectLabel,
  promptModelId,
  autoModelId,
  threshold,
  promptConfidence,
  promptConfidenceText,
  promptMappings,
  supportsPromptMapping,
  promptSourceLabels,
  convertToPolygon,
  mappings,
  modelRegion,
  promptRegion,
  autoRegion,
  regionResetKey,
  modelInvalid,
  promptInvalid,
  autoInvalid,
  canvasTask,
  loadingModels,
  busy,
  width,
  height,
  thresholdText,
  options,
  promptOptions,
  sourceLabels,
  region,
  cannotRun,
  handleOpenChange,
  handleReset,
  handleRun,
  handlePickRegion,
  handleRegion,
  handlePrompt,
} = useAiAnnotationPanel(props, handleOpen, handleRunRequest);
/** 面板状态交给工作台协调其他绘制工具。 */
function handleOpen(value: boolean): void {
  emit("openChange", value);
}
/** 结果仍由工作台统一写入，配置组件不直接修改数据。 */
function handleRunRequest(request: ImageAnnotationAssistanceRequest): void {
  emit("run", request);
}
/** 下拉浮层留在卡片内，点击选项不会触发外部关闭。 */
function popupContainer(trigger: HTMLElement): HTMLElement {
  return trigger.closest<HTMLElement>(".annotation-tool-panel") ?? trigger;
}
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
        v-if="canvasTask !== 'region'"
        class="aip-panel"
        :width="350"
        :title="t('imageAnnotationAi.title')"
        :light="light"
        :tools-element="toolsElement"
        :canvas-element="canvasElement"
        :anchor-element="triggerButton"
        @close="handleOpenChange(false)"
      >
        <span id="aip-model-type-label" class="atp-label">{{
          t("imageAnnotationAi.modelType")
        }}</span>
        <RadioGroup
          v-model:value="tab"
          class="atp-methods font-sm"
          aria-labelledby="aip-model-type-label"
        >
          <RadioButton value="model">{{
            t("imageAnnotationAi.tabs.model")
          }}</RadioButton>
          <RadioButton value="prompt">{{
            t("imageAnnotationAi.tabs.prompt")
          }}</RadioButton>
          <RadioButton value="auto">{{
            t("imageAnnotationAi.tabs.auto")
          }}</RadioButton>
        </RadioGroup>
        <template v-if="tab === 'model'">
          <label id="aip-project-labels" class="atp-label font-sm">{{
            t("imageAnnotationAi.label")
          }}</label>
          <div
            class="aip-project-labels"
            role="group"
            aria-labelledby="aip-project-labels"
            :aria-busy="loadingModels"
          >
            <button
              v-for="option in projectLabels"
              :key="option.id"
              type="button"
              class="aip-project-label font-sm"
              :aria-pressed="selectedLabelIds.includes(option.id)"
              :disabled="busy"
              @click="toggleProjectLabel(option.id)"
            >
              <i :style="{ background: option.color }" aria-hidden="true" />{{
                option.label
              }}
            </button>
            <span
              v-if="!projectLabels.length"
              class="aip-project-empty font-sm"
              role="status"
              >{{
                t(
                  loadingModels
                    ? "imageAnnotationAi.labelsLoading"
                    : "imageAnnotationAi.labelsEmpty",
                )
              }}</span
            >
          </div>
          <AnnotationAiRegion
            :key="regionResetKey"
            v-model:value="modelRegion"
            :image-width="width"
            :image-height="height"
            :disabled="busy"
            :picking="canvasTask === 'region'"
            @invalid="modelInvalid = $event"
            @pick="handlePickRegion"
          />
        </template>
        <template v-else-if="tab === 'prompt'">
          <label class="atp-label font-sm" for="aip-prompt-model">{{
            t("imageAnnotationAi.model")
          }}</label>
          <Select
            id="aip-prompt-model"
            v-model:value="promptModelId"
            class="atp-select font-sm"
            :options="promptOptions"
            :aria-label="t('imageAnnotationAi.model')"
            :disabled="busy"
            :loading="loadingModels"
            :get-popup-container="popupContainer"
          />
          <label class="aip-switch font-sm">
            <span>{{ t("imageAnnotationAi.convertPolygon") }}</span>
            <Switch
              v-model:checked="convertToPolygon"
              :disabled="busy"
              :aria-label="t('imageAnnotationAi.convertPolygon')"
            />
          </label>
          <AnnotationAiMappings
            v-if="supportsPromptMapping"
            v-model:value="promptMappings"
            :source-labels="promptSourceLabels"
            :disabled="busy"
          />
          <div
            class="annotation-slider-row annotation-slider-row--peer font-sm"
            :class="{ 'annotation-slider-row--light': light }"
          >
            <label id="aip-prompt-confidence-label">{{
              t("imageAnnotationAi.confidence")
            }}</label>
            <Slider
              v-model:value="promptConfidence"
              aria-labelledby="aip-prompt-confidence-label"
              :aria-label-for-handle="t('imageAnnotationAi.confidence')"
              :min="0"
              :max="1"
              :step="0.01"
              :disabled="busy"
            />
            <output>{{ promptConfidenceText }}</output>
          </div>
          <AnnotationAiRegion
            :key="regionResetKey"
            v-model:value="promptRegion"
            :image-width="width"
            :image-height="height"
            :disabled="busy"
            :picking="canvasTask === 'region'"
            @invalid="promptInvalid = $event"
            @pick="handlePickRegion"
          />
        </template>
        <template v-else>
          <label class="atp-label font-sm" for="aip-auto-model">{{
            t("imageAnnotationAi.model")
          }}</label>
          <Select
            id="aip-auto-model"
            v-model:value="autoModelId"
            class="atp-select font-sm"
            :options="options"
            :aria-label="t('imageAnnotationAi.model')"
            :disabled="busy"
            :loading="loadingModels"
            :get-popup-container="popupContainer"
          />
          <AnnotationAiMappings
            v-model:value="mappings"
            :source-labels="sourceLabels"
            :disabled="busy"
          />
          <div
            class="annotation-slider-row annotation-slider-row--peer font-sm"
            :class="{ 'annotation-slider-row--light': light }"
          >
            <label id="aip-auto-confidence-label">{{
              t("imageAnnotationAi.confidence")
            }}</label>
            <Slider
              v-model:value="threshold"
              aria-labelledby="aip-auto-confidence-label"
              :aria-label-for-handle="t('imageAnnotationAi.confidence')"
              :min="0"
              :max="1"
              :step="0.01"
              :disabled="busy"
            />
            <output>{{ thresholdText }}</output>
          </div>
          <AnnotationAiRegion
            :key="regionResetKey"
            v-model:value="autoRegion"
            :image-width="width"
            :image-height="height"
            :disabled="busy"
            :picking="canvasTask === 'region'"
            @invalid="autoInvalid = $event"
            @pick="handlePickRegion"
          />
        </template>
        <footer class="aip-actions">
          <Button :disabled="busy" @click="handleReset">{{
            t("imageAnnotationAi.reset")
          }}</Button>
          <Button
            type="primary"
            :loading="running"
            :disabled="cannotRun"
            :aria-pressed="!!canvasTask && tab === 'prompt'"
            @click="handleRun"
          >
            {{ t("imageAnnotationAi.run") }}
          </Button>
        </footer>
      </AnnotationToolPanelShell>
    </Teleport>
    <AnnotationAiCanvasInput
      v-if="open && canvasElement"
      :canvas-element="canvasElement"
      :task="canvasTask"
      :region="region"
      @region="handleRegion"
      @prompt="handlePrompt"
    />
  </div>
</template>

<style scoped lang="less">
@import "../annotation-slider.less";
// 标签映射的下拉框随窄面板收缩，长选项由控件自身省略显示。
.aip-panel :deep(.ant-select) {
  width: 100%;
  min-width: 0;
  max-width: 100%;
}
.aip-switch {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.aip-project-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.aip-project-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 4px 10px;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-input-bg, #111c2d);
  color: var(--iaw-text, #dce6f5);
  cursor: pointer;
}
.aip-project-label i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.aip-project-label[aria-pressed="true"] {
  border-color: var(--dm-primary, #1677ff);
}
.aip-project-label:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.aip-project-label:focus-visible {
  outline: 2px solid var(--dm-primary, #1677ff);
  outline-offset: 2px;
}
.aip-project-empty {
  color: var(--iaw-text-muted, #8798b1);
}
.aip-panel.atp--light .aip-project-label {
  color: var(--dm-text, #202632);
  background: #fff;
  border-color: var(--dm-border, #d9d9d9);
}
.aip-panel.atp--light .aip-project-label[aria-pressed="true"] {
  border-color: var(--dm-primary, #1677ff);
}
.aip-panel :deep(.ant-btn) {
  box-shadow: none;
}
.aip-panel:not(.atp--light) :deep(.ant-btn-default) {
  background: #111c2d;
  color: #dce6f5;
  border-color: #2a405d;
}
.aip-panel:not(.atp--light) :deep(.ant-btn-text) {
  color: #dce6f5;
}
.aip-panel:not(.atp--light) :deep(.ant-btn-text:disabled) {
  color: #4f5d72;
}
.aip-panel:not(.atp--light) :deep(.ant-switch:not(.ant-switch-checked)) {
  background: #3b4657;
}
.annotation-ai-panel {
  flex-shrink: 0;
}
.aip-trigger {
  position: relative;
  isolation: isolate;
  box-sizing: border-box;
  display: grid;
  width: var(--iaw-tool-button-size, 48px);
  height: var(--iaw-tool-button-size, 48px);
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--iaw-tool-text, #a7b5c9);
  cursor: pointer;
}
.aip-trigger::before {
  position: absolute;
  z-index: -1;
  top: 50%;
  left: 50%;
  box-sizing: border-box;
  width: 36px;
  height: 36px;
  content: "";
  transform: translate(-50%, -50%);
  border: 1px solid var(--iaw-tool-state-border, transparent);
  border-radius: 8px;
  background: var(--iaw-tool-state-bg, transparent);
  pointer-events: none;
}

.aip-trigger:hover:not(:disabled),
.aip-trigger:focus-visible {
  --iaw-tool-state-border: #1e3b5d;
  --iaw-tool-state-bg: #101c2d;
  color: var(--iaw-text-hover, #eef4ff);
}
.aip-trigger.iaw-tool--active {
  --iaw-tool-state-border: #2f72f6;
  --iaw-tool-state-bg: #2f72f6;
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
  --iaw-tool-state-border: var(--dm-primary, #1677ff);
  --iaw-tool-state-bg: var(--dm-primary-bg, #e6f4ff);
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
