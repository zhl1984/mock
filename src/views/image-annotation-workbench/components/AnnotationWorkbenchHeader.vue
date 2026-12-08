<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  LeftOutlined,
  RightOutlined,
  BulbOutlined,
} from "@ant-design/icons-vue";
import SampleWorkflowActions from "@/components/annotation/SampleWorkflowActions.vue";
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
  laneLine?: boolean;
  isSubmitted?: boolean;
  reviewDecision?: "pass" | "reject";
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
    props.isSaved && !props.isSubmitted && !(props.isQualityMode && props.reviewDecision),
  "iaw-status-dot--submitted": props.isQualityMode ? !!props.reviewDecision : props.isSubmitted,
}));
const statusLabel = computed(() =>
  props.isQualityMode && props.reviewDecision
    ? (props.reviewDecision === "pass" ? "已通过" : "已驳回")
    :
  t(
    `imageAnnotationWorkbench.submission.${
      props.isSubmitted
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
      <div class="iaw-status font-base">
        <span :class="statusDotClass" class="iaw-status-dot" /><span
          class="iaw-status-label"
          >{{ statusLabel }}</span
        >
      </div>
      <span class="iaw-divider" />
      <span
        class="iaw-mode font-base"
        :class="{ 'iaw-mode--review': isQualityMode }"
      >
        <span class="iaw-mode-dot" aria-hidden="true" />{{ modeLabel }}
      </span>
      <span class="iaw-divider" />
      <time class="iaw-elapsed-time font-base" aria-label="本次作业时长">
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
        class="iaw-sample-input font-base"
        inputmode="numeric"
        :aria-label="t('imageAnnotationWorkbench.sampleNavigation.current')"
        :title="sampleName"
        :disabled="storageBusy"
        @press-enter="emit('sampleCommit')"
        @blur="emit('sampleCommit')"
      />
      <span class="iaw-sample-total font-base">/ {{ totalSamples }}</span>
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
        <SampleWorkflowActions
          :review-mode="isQualityMode"
          :completion="{ submitted: isSubmitted, reviewDecision: reviewDecision }"
          :disabled="storageBusy"
          :can-undo="canUndo"
          :can-redo="canRedo"
          :labels="{ edit: t('imageAnnotationWorkbench.submission.edit') }"
          @undo="emit('undo')"
          @redo="emit('redo')"
          @save="emit('save')"
          @submit="emit('submit')"
          @edit="emit('edit')"
          @reject="emit('reject')"
          @pass="emit('pass')"
        />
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
        :lane-line="laneLine"
        @help-open-change="emit('helpOpenChange', $event)"
      />
    </div>
  </header>
</template>
<style lang="less" src="../workbench-header.less"></style>
