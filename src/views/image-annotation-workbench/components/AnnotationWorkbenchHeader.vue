<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  LeftOutlined,
  RightOutlined,
  BulbOutlined,
  CheckCircleOutlined,
  RollbackOutlined,
  RedoOutlined,
  SaveOutlined,
  EditOutlined,
  SendOutlined,
  UndoOutlined,
} from "@ant-design/icons-vue";
import AnnotationWorkbenchTools from "./AnnotationWorkbenchTools.vue";
// 两个工作台共用结构及样式，页面分别负责业务保存与样本切换。
const props = defineProps<{
  isSaved: boolean;
  isQualityMode: boolean;
  elapsedTimeText: string;
  canGoPrevious: boolean;
  canGoNext: boolean;
  storageBusy: boolean;
  canUndo: boolean;
  canRedo: boolean;
  totalSamples: number;
  sampleName: string;
  isLightTheme: boolean;
  medical?: boolean;
  isSubmitted?: boolean;
}>();
const inputSample = defineModel<string | number>("inputSample", {
  required: true,
});
const emit = defineEmits<{
  sampleMove: [direction: number];
  sampleCommit: [];
  undo: [];
  redo: [];
  save: [];
  submit: [];
  edit: [];
  reject: [];
  pass: [];
  themeChange: [];
  helpOpenChange: [open: boolean];
}>();
const { t } = useI18n();
const modeLabel = computed(() =>
  props.isQualityMode ? "审核模式" : "标注模式",
);
// 2D提交状态优先于保存状态；未提交及医疗继续反映是否已保存。
const statusDotClass = computed(() => ({
  "iaw-status-dot--saved":
    props.isSaved && (props.medical || !props.isSubmitted),
  "iaw-status-dot--submitted": !props.medical && props.isSubmitted,
}));
const statusLabel = computed(() =>
  t(
    `imageAnnotationWorkbench.submission.${
      !props.medical && props.isSubmitted
        ? "submitted"
        : props.isSaved
          ? "saved"
          : "unsaved"
    }`,
  ),
);
</script>
<template>
  <header class="iaw-header" :class="{ 'iaw-header--light': isLightTheme }">
    <div class="iaw-actions">
      <div class="iaw-status">
        <span :class="statusDotClass" class="iaw-status-dot" /><span
          class="iaw-status-label"
          >{{ statusLabel }}</span
        >
      </div>
      <span class="iaw-divider" />
      <span class="iaw-mode" :class="{ 'iaw-mode--review': isQualityMode }">
        <span class="iaw-mode-dot" aria-hidden="true" />{{ modeLabel }}
      </span>
      <span class="iaw-divider" />
      <time class="iaw-elapsed-time" aria-label="本次作业时长">
        {{ elapsedTimeText }}
      </time>
    </div>
    <div class="iaw-samples">
      <button
        type="button"
        class="font-sm"
        :aria-label="t('imageAnnotationWorkbench.sampleNavigation.previous')"
        :title="t('imageAnnotationWorkbench.sampleNavigation.previous')"
        :disabled="!canGoPrevious || storageBusy"
        @click="emit('sampleMove', -1)"
      >
        <LeftOutlined aria-hidden="true" />
      </button>
      <a-input
        v-model:value="inputSample"
        class="iaw-sample-input font-sm"
        inputmode="numeric"
        :aria-label="t('imageAnnotationWorkbench.sampleNavigation.current')"
        :title="sampleName"
        :disabled="storageBusy"
        @press-enter="emit('sampleCommit')"
        @blur="emit('sampleCommit')"
      />
      <span class="iaw-sample-total font-sm">/ {{ totalSamples }}</span>
      <button
        type="button"
        class="font-sm"
        :aria-label="t('imageAnnotationWorkbench.sampleNavigation.next')"
        :title="t('imageAnnotationWorkbench.sampleNavigation.next')"
        :disabled="!canGoNext || storageBusy"
        @click="emit('sampleMove', 1)"
      >
        <RightOutlined aria-hidden="true" />
      </button>
    </div>
    <div class="iaw-header-tools">
      <!-- 任务工作台按已有流程提供操作，未提供时沿用普通2D和医疗按钮。 -->
      <slot name="actions">
        <button
          v-if="!isQualityMode"
          type="button"
          class="iaw-header-icon"
          :disabled="!canUndo"
          aria-label="撤回"
          title="撤回"
          @click="emit('undo')"
        >
          <UndoOutlined />
        </button>
        <button
          v-if="!isQualityMode"
          type="button"
          class="iaw-header-icon"
          :disabled="!canRedo"
          aria-label="恢复"
          title="恢复"
          @click="emit('redo')"
        >
          <RedoOutlined />
        </button>
        <template v-if="!isQualityMode">
          <button
            v-if="!isSubmitted"
            type="button"
            class="iaw-header-icon"
            :disabled="storageBusy"
            aria-label="保存"
            title="保存"
            @click="emit('save')"
          >
            <SaveOutlined />
          </button>
          <button
            v-if="!isSubmitted"
            type="button"
            class="iaw-header-icon"
            :disabled="storageBusy"
            aria-label="提交"
            title="提交"
            @click="emit('submit')"
          >
            <SendOutlined />
          </button>
          <button
            v-else
            type="button"
            class="iaw-header-icon"
            :disabled="storageBusy"
            :aria-label="t('imageAnnotationWorkbench.submission.edit')"
            :title="t('imageAnnotationWorkbench.submission.edit')"
            @click="emit('edit')"
          >
            <EditOutlined />
          </button>
        </template>
        <template v-else>
          <button
            type="button"
            class="iaw-header-icon"
            :disabled="storageBusy"
            aria-label="驳回"
            title="驳回"
            @click="emit('reject')"
          >
            <RollbackOutlined />
          </button>
          <button
            type="button"
            class="iaw-header-icon"
            :disabled="storageBusy"
            aria-label="通过"
            title="通过"
            @click="emit('pass')"
          >
            <CheckCircleOutlined />
          </button>
        </template>
      </slot>
      <button
        type="button"
        class="iaw-theme-switch"
        :aria-label="isLightTheme ? '切换到夜间主题' : '切换到日间主题'"
        :title="isLightTheme ? '夜间主题' : '日间主题'"
        @click="emit('themeChange')"
      >
        <BulbOutlined />
      </button>
      <AnnotationWorkbenchTools
        :light="isLightTheme"
        :medical="medical"
        @help-open-change="emit('helpOpenChange', $event)"
      />
    </div>
  </header>
</template>
<style scoped lang="less">
.iaw-header {
  box-sizing: border-box;
  display: grid;
  height: 48px;
  min-height: 48px;
  flex-shrink: 0;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  padding: 0 14px;
  border: 1px solid var(--iaw-card-border, #20314a);
  border-radius: var(--iaw-card-radius, 8px);
  background: var(--iaw-card-bg, #0b1220);
}
.iaw-actions,
.iaw-samples,
.iaw-status {
  display: flex;
  align-items: center;
}
.iaw-actions {
  min-width: 0;
  flex-wrap: wrap;
  gap: 8px;
}
.iaw-elapsed-time {
  min-width: 52px;
  color: var(--iaw-text-secondary, #b7c4d7);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  line-height: 30px;
  text-align: center;
  white-space: nowrap;
}
.iaw-samples button {
  box-sizing: border-box;
  display: inline-flex;
  width: var(--iaw-header-button-size, 28px);
  height: var(--iaw-header-button-size, 28px);
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-input-bg, #111c2d);
  color: var(--iaw-text-secondary, #b7c4d7);
  cursor: pointer;
  font-weight: 400;
  line-height: 1;
  white-space: nowrap;
}
.iaw-samples button:hover:not(:disabled),
.iaw-samples button:focus-visible {
  border-color: var(--dm-primary);
  color: var(--dm-primary-hover);
}
.iaw-samples button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.iaw-mode {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--iaw-text-secondary, #b7c4d7);
  font-size: 12px;
  line-height: 30px;
  white-space: nowrap;
}
.iaw-mode-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #1668dc;
  box-shadow: 0 0 7px rgba(22, 104, 220, 0.7);
}
.iaw-mode--review .iaw-mode-dot {
  background: #9254de;
  box-shadow: 0 0 7px rgba(146, 84, 222, 0.7);
}
.iaw-header-tools {
  display: inline-flex;
  justify-self: end;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
.iaw-header-icon,
.iaw-theme-switch,
:deep(.arp-sample-comment) {
  box-sizing: border-box;
  display: grid;
  width: var(--iaw-header-button-size, 30px);
  height: var(--iaw-header-button-size, 30px);
  flex-shrink: 0;
  padding: 0;
  place-items: center;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-input-bg, #111c2d);
  color: var(--iaw-text-secondary, #b7c4d7);
  cursor: pointer;
  font-size: 16px;
}
.iaw-header-icon:hover:not(:disabled),
.iaw-header-icon:focus-visible,
.iaw-theme-switch:hover,
.iaw-theme-switch:focus-visible,
:deep(.arp-sample-comment:hover:not(:disabled)),
:deep(.arp-sample-comment:focus-visible) {
  border-color: var(--dm-primary);
  color: var(--dm-primary-hover);
}
.iaw-header-icon:disabled,
:deep(.arp-sample-comment:disabled) {
  opacity: 0.5;
  cursor: not-allowed;
}
.iaw-divider {
  width: 1px;
  height: 20px;
  flex-shrink: 0;
  margin: 0 2px;
  background: var(--iaw-card-border, #20314a);
}
.iaw-samples {
  flex-wrap: wrap;
  justify-self: center;
  gap: 8px;
}
// 使用业务容器宽度而非窗口断点，PRD 展开时同样能触发换行。
@container image-workbench (max-width: 1150px) {
  .iaw-header {
    height: auto;
    flex-shrink: 0;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    padding: 10px;
  }
  .iaw-samples {
    grid-column: 1 / -1;
    grid-row: 2;
  }
}
@container image-workbench (max-width: 650px) {
  .iaw-header {
    grid-template-columns: minmax(0, 1fr);
  }
  .iaw-header-tools {
    grid-row: 3;
    justify-self: center;
  }
}
.iaw-sample-input {
  box-sizing: border-box;
  width: var(--iaw-sample-input-width, 60px);
  height: var(--iaw-header-button-size, 28px);
  flex-shrink: 0;
  padding: 0 8px;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-input-bg, #111c2d);
  color: var(--iaw-text-secondary, #b7c4d7);
  font-family: inherit;
  font-weight: 400;
  line-height: calc(var(--iaw-header-button-size, 28px) - 2px);
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.iaw-sample-input:hover:not(:disabled),
.iaw-sample-input:focus {
  border-color: var(--dm-primary);
  box-shadow: none;
}
.iaw-sample-input:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.iaw-sample-total {
  display: inline-flex;
  height: 28px;
  align-items: center;
  flex-shrink: 0;
  color: var(--iaw-text-secondary, #b7c4d7);
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.iaw-status {
  max-width: 210px;
  height: 30px;
  gap: 7px;
  color: var(--iaw-text-secondary, #b7c4d7);
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
}
.iaw-status-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #e6a325;
  box-shadow: 0 0 7px rgba(230, 163, 37, 0.7);
}
.iaw-status-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.iaw-status-dot--saved {
  background: #52c41a;
  box-shadow: 0 0 7px rgba(82, 196, 26, 0.7);
}
.iaw-status-dot--submitted {
  background: #1668dc;
  box-shadow: 0 0 7px rgba(22, 104, 220, 0.7);
}
.iaw-header.iaw-header--light {
  border-color: var(--iaw-light-border);
  background: var(--iaw-light-card);
  box-shadow: none;
}
.iaw-header--light .iaw-samples button {
  border-color: var(--dm-border);
  background: var(--iaw-light-card);
  color: var(--iaw-light-text-secondary);
}
.iaw-header--light .iaw-samples button:hover:not(:disabled),
.iaw-header--light .iaw-samples button:focus-visible {
  border-color: var(--dm-primary);
  color: var(--dm-primary);
}
.iaw-header--light .iaw-divider {
  background: var(--iaw-light-border);
}
.iaw-header--light .iaw-sample-input,
.iaw-header--light .iaw-header-icon,
.iaw-header--light .iaw-theme-switch,
.iaw-header--light :deep(.arp-sample-comment) {
  border-color: var(--dm-border) !important;
  background: var(--iaw-light-card) !important;
  color: var(--iaw-light-text-secondary) !important;
}
.iaw-header--light .iaw-header-icon:hover:not(:disabled),
.iaw-header--light .iaw-header-icon:focus-visible,
.iaw-header--light .iaw-theme-switch:hover,
.iaw-header--light .iaw-theme-switch:focus-visible,
.iaw-header--light :deep(.arp-sample-comment:hover:not(:disabled)),
.iaw-header--light :deep(.arp-sample-comment:focus-visible) {
  border-color: var(--dm-primary) !important;
  color: var(--dm-primary) !important;
}
.iaw-header--light .iaw-status,
.iaw-header--light .iaw-mode,
.iaw-header--light .iaw-elapsed-time {
  color: var(--iaw-light-text-secondary);
}
.iaw-header--light .iaw-sample-input:hover:not(:disabled),
.iaw-header--light .iaw-sample-input:focus {
  border-color: var(--dm-primary) !important;
}
.iaw-header--light .iaw-sample-total {
  color: var(--iaw-light-text-secondary);
}
</style>
