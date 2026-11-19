<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { RadioButton, RadioGroup } from "ant-design-vue";
import {
  AimOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
} from "@ant-design/icons-vue";
import type { RadioChangeEvent } from "ant-design-vue/es/radio/interface";
import type { AnnotationSkeleton, SkeletonPointState } from "../types";

const props = defineProps<{
  skeleton: AnnotationSkeleton;
  value?: Record<string, SkeletonPointState>;
  disabled?: boolean;
  light?: boolean;
}>();
const emit = defineEmits<{
  change: [value: Record<string, SkeletonPointState>];
}>();
const { t } = useI18n();
const states: SkeletonPointState[] = ["predicted", "occluded", "visible"];
// 按对象快照点序显示，历史点无状态时直接展示可见，不产生自动保存。
const rows = computed(() =>
  props.skeleton.points.map((point) => ({
    ...point,
    state: props.value?.[point.id] ?? "visible",
    stateLabel: t("imageAnnotationWorkbench.skeletonInfo.stateFor", {
      point: point.name,
    }),
  })),
);
/** 逐点更新整个新字典，父级沿用当前帧编辑、暂存与撤销流程。 */
function handleChange(id: string, event: RadioChangeEvent): void {
  if (props.disabled) return;
  const state = event.target.value;
  if (!states.some((option) => option === state) || props.value?.[id] === state)
    return;
  emit("change", { ...props.value, [id]: state as SkeletonPointState });
}
</script>

<template>
  <fieldset
    class="annotation-skeleton-point-info"
    :class="{ 'aspi--light': light }"
  >
    <legend class="font-base">
      {{ t("imageAnnotationWorkbench.skeletonInfo.title") }}
    </legend>
    <div v-for="point in rows" :key="point.id" class="aspi-row font-sm">
      <span class="aspi-name" :title="point.name">
        <AimOutlined class="aspi-marker" :style="{ color: point.color }" />
        <span class="aspi-name-text">{{ point.name }}</span>
      </span>
      <RadioGroup
        class="aspi-states"
        :value="point.state"
        :disabled="disabled"
        :aria-label="point.stateLabel"
        @change="handleChange(point.id, $event)"
      >
        <RadioButton
          v-for="state in states"
          :key="state"
          :value="state"
          :title="t(`imageAnnotationWorkbench.skeletonInfo.${state}`)"
        >
          <svg
            v-if="state === 'predicted'"
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            stroke-width="1.2"
            stroke-dasharray="2 1.5"
            aria-hidden="true"
          >
            <rect x="2" y="2" width="12" height="12" rx="1" />
          </svg>
          <EyeInvisibleOutlined v-else-if="state === 'occluded'" />
          <EyeOutlined v-else />
          <span class="aspi-state-text">{{
            t(`imageAnnotationWorkbench.skeletonInfo.${state}`)
          }}</span>
        </RadioButton>
      </RadioGroup>
    </div>
  </fieldset>
</template>

<style scoped>
.annotation-skeleton-point-info {
  min-width: 0;
  margin: 0 0 16px;
  padding: 0;
  border: 0;
  color: var(--iaw-text-secondary, #b7c4d7);
}
.annotation-skeleton-point-info legend {
  margin-bottom: 8px;
}
.aspi-row {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 0;
}
.aspi-name {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
}
.aspi-marker {
  flex-shrink: 0;
}
.aspi-name-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 图标保留读屏名称，原生单选支持Tab和方向键交互。 */
.aspi-state-text {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
/* 三态保持紧凑分段布局；颜色显式接收主题，避免Ant默认浅色污染深色面板。 */
.aspi-states {
  display: flex;
  flex-shrink: 0;
}
.aspi-states :deep(.ant-radio-button-wrapper) {
  display: inline-flex;
  width: 30px;
  height: 26px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-color: var(--iaw-control-border, #2a405d);
  background: var(--iaw-input-bg, #111c2d);
  color: var(--iaw-text-muted, #8798b1);
}
.aspi-states :deep(.ant-radio-button-wrapper::before) {
  background: var(--iaw-control-border, #2a405d);
}
.aspi-states :deep(.ant-radio-button-wrapper-checked) {
  z-index: 1;
  border-color: var(--dm-primary, #1677ff);
  background: var(--iaw-active-bg, #18304c);
  color: var(--dm-primary, #1677ff);
}
.aspi-states :deep(.ant-radio-button-wrapper-checked::before) {
  background: var(--dm-primary, #1677ff);
}
.aspi--light {
  color: var(--iaw-light-text-secondary, #595959);
}
.aspi--light .aspi-states :deep(.ant-radio-button-wrapper) {
  border-color: var(--dm-border, #d9d9d9);
  background: var(--dm-bg-container, #fff);
  color: var(--iaw-light-text-secondary, #595959);
}
.aspi--light .aspi-states :deep(.ant-radio-button-wrapper::before) {
  background: var(--dm-border, #d9d9d9);
}
.aspi--light .aspi-states :deep(.ant-radio-button-wrapper-checked) {
  border-color: var(--dm-primary, #1677ff);
  background: var(--dm-primary-bg, #e6f4ff);
  color: var(--dm-primary, #1677ff);
}
.aspi-states :deep(.ant-radio-button-wrapper-disabled) {
  opacity: 0.5;
}
</style>
