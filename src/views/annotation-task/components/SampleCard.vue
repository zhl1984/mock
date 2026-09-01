<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import type { AnnotationTaskSample } from "../types";
import { getSampleIssueClass } from "../utils";

const props = withDefaults(
  defineProps<{
    sample: AnnotationTaskSample;
    compact?: boolean;
  }>(),
  { compact: false },
);

const emit = defineEmits<{
  open: [sample: AnnotationTaskSample];
}>();

const { t } = useI18n();
const hasIssue = computed(
  () => props.sample.issueLevel !== "none" && props.sample.issueCount > 0,
);

const popoverOverlayStyle = {
  padding: "0",
  background: "transparent",
};

/** 将点击事件连同样本数据交给父页面处理工作台跳转。 */
function handleOpen() {
  emit("open", props.sample);
}

/** 将接口返回的问题处理类型映射为统一的样本等级样式。 */
function getIssueLevel(handling: string) {
  return handling === "必须修改" ? "mustFix" : "suggestion";
}
</script>

<template>
  <a-popover
    overlay-class-name="annotation-sample-popover-overlay"
    :overlay-style="popoverOverlayStyle"
    :trigger="hasIssue ? 'hover' : []"
  >
    <template #title>
      <div class="annotation-sample-popover-title">
        <strong>{{ sample.name.replace(/\s+/g, "") }}</strong>
        <span class="annotation-sample-popover-total">
          {{
            t("annotationTask.detail.issueTotal", { count: sample.issueCount })
          }}
        </span>
      </div>
    </template>
    <template #content>
      <div class="annotation-sample-popover">
        <article
          v-for="(issue, index) in sample.issues ||
          (sample.issueDetail ? [sample.issueDetail] : [])"
          :key="`${sample.id}-issue-${index}`"
          class="annotation-sample-issue"
        >
          <div class="annotation-sample-issue-head">
            <strong>{{ issue.objectName }}</strong>
            <span
              class="annotation-sample-issue-level"
              :class="`annotation-sample-issue-level--${getIssueLevel(issue.handling)}`"
              >{{ issue.handling }}</span
            >
          </div>
          <div class="annotation-sample-issue-comment">{{ issue.comment }}</div>
          <div v-if="issue.location" class="annotation-sample-issue-location">
            {{ issue.location }}
          </div>
        </article>
        <div
          v-if="!sample.issues?.length && !sample.issueDetail"
          class="annotation-sample-empty"
        >
          {{ sample.issueSummary || t("annotationTask.detail.noIssue") }}
        </div>
      </div>
    </template>
    <a-card
      :hoverable="hasIssue"
      size="small"
      :class="[
        'annotation-sample-card',
        { 'annotation-sample-card--compact': compact },
        getSampleIssueClass(sample.issueLevel),
      ]"
      @click="handleOpen"
    >
      <div class="annotation-sample-card-line">
        <template v-if="!compact">
          <span class="annotation-sample-card-code">{{ sample.code }}</span>
          <span class="annotation-sample-card-name">{{ sample.name }}</span>
        </template>
        <span v-else class="annotation-sample-card-name">{{
          sample.name
        }}</span>
        <a-tag
          v-if="!compact && sample.issueLevel !== 'none'"
          :color="sample.issueLevel === 'mustFix' ? 'error' : 'warning'"
          >{{ t(`annotationTask.detail.issue.${sample.issueLevel}`) }}</a-tag
        >
      </div>
    </a-card>
  </a-popover>
</template>

<style scoped lang="less">
.annotation-sample-card {
  cursor: pointer;
  border: 1px solid var(--dm-border);
  transition:
    border-color 0.2s,
    box-shadow 0.2s;
}
.annotation-sample-card:hover {
  border-color: var(--dm-text-3);
  background: var(--dm-fill-3);
  box-shadow: 0 3px 10px rgb(0 0 0 / 10%);
}
.annotation-sample-card :deep(.ant-card-body) {
  min-height: 0;
  padding: 8px 16px;
}
.annotation-sample-card--compact {
  display: inline-block;
  width: auto;
  box-shadow: none;
}
.annotation-sample-card--compact :deep(.ant-card-body) {
  padding: 2px 8px;
}
.annotation-task-sample--must-fix {
  border-color: var(--dm-error-border);
  background: var(--dm-error-bg);
}
.annotation-task-sample--must-fix:hover {
  border-color: var(--dm-error);
  background: var(--dm-error-bg);
}
.annotation-task-sample--suggestion {
  border-color: var(--dm-warning-border);
  background: var(--dm-warning-bg);
}
.annotation-task-sample--suggestion:hover {
  border-color: var(--dm-warning);
  background: var(--dm-warning-bg);
}
.annotation-sample-card--compact.annotation-task-sample--must-fix {
  border-color: var(--dm-error-border);
  background: var(--dm-error-bg);
}
.annotation-sample-card--compact.annotation-task-sample--suggestion {
  border-color: var(--dm-warning-border);
  background: var(--dm-warning-bg);
}
.annotation-sample-card-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.annotation-sample-card-code {
  flex: 0 0 auto;
  color: var(--dm-text-3);
  font-size: 0.11rem;
}
.annotation-sample-card-name {
  min-width: 0;
  overflow: hidden;
  color: var(--dm-text);
  font-size: 0.13rem;
  font-weight: 600;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.annotation-sample-card--compact .annotation-sample-card-name {
  color: var(--dm-primary);
  font-weight: 400;
}
.annotation-sample-card--compact.annotation-task-sample--must-fix
  .annotation-sample-card-name {
  color: var(--dm-error);
}
.annotation-sample-card--compact.annotation-task-sample--suggestion
  .annotation-sample-card-name {
  color: var(--dm-warning);
}
.annotation-sample-card-line :deep(.ant-tag) {
  flex: 0 0 auto;
  margin-inline-end: 0;
  padding-inline: 4px;
  font-size: 0.11rem;
  line-height: 18px;
}
:global(.annotation-sample-popover-overlay) {
  background: transparent;
  padding: 0;
  box-shadow: none;
  border: 0;

  &.ant-popover {
    padding: 0;
    background: transparent;
    box-shadow: none;
  }

  .ant-popover-inner {
    width: 515px;
    padding: 0;
    overflow: hidden;
    border-radius: 14px;
    border: 1px solid var(--dm-border-2);
    background: var(--dm-bg-elevated);
    box-shadow:
      0 12px 28px rgb(0 0 0 / 16%),
      0 3px 8px rgb(0 0 0 / 8%);
  }
  .ant-popover-title {
    margin: 0;
    padding: 18px 20px 14px;
    border-bottom: 1px solid var(--dm-border-2);
    color: var(--dm-text);
  }
  .ant-popover-inner-content {
    padding: 16px 20px 18px;
  }
}
:global(.annotation-sample-popover-overlay .ant-popover-arrow::before) {
  background: var(--dm-bg-elevated);
}
.annotation-sample-popover {
  display: grid;
  gap: 12px;
  color: var(--dm-text-2);
}
.annotation-sample-popover-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  font-size: 0.22rem;
}
.annotation-sample-popover-total {
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--dm-fill-3);
  color: var(--dm-text-2);
  font-size: 0.14rem;
}
.annotation-sample-issue {
  padding: 14px;
  border-radius: 12px;
  background: var(--dm-fill-4);
}
.annotation-sample-issue-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--dm-text);
  font-size: 0.16rem;
}
.annotation-sample-issue-level {
  padding: 8px 12px;
  border-radius: 8px;
  color: #fff;
  font-size: 0.14rem;
  font-weight: 600;
}
.annotation-sample-issue-level--mustFix {
  background: #f5222d;
}
.annotation-sample-issue-level--suggestion {
  background: #d48806;
}
.annotation-sample-issue-comment,
.annotation-sample-issue-location {
  margin-top: 12px;
  color: var(--dm-text-2);
  font-size: 0.14rem;
  line-height: 1.5;
}
.annotation-sample-issue-location {
  margin-top: 8px;
  font-weight: 600;
}
.annotation-sample-empty {
  color: var(--dm-text-2);
}
:global(html.theme-dark .annotation-sample-popover-overlay) {
  .ant-popover-inner {
    background: #070b18;
  }
  .ant-popover-title {
    border-bottom-color: rgb(255 255 255 / 12%);
    color: #f5f7ff;
  }
}
:global(
  html.theme-dark .annotation-sample-popover-overlay .ant-popover-arrow::before
) {
  background: #070b18;
}
:global(html.theme-dark .annotation-sample-popover) {
  color: #c4ccdd;
}
:global(html.theme-dark .annotation-sample-popover-total) {
  background: #1b2232;
  color: #c4ccdd;
}
:global(html.theme-dark .annotation-sample-issue) {
  background: #0e1728;
}
:global(html.theme-dark .annotation-sample-issue-head) {
  color: #f5f7ff;
}
:global(html.theme-dark .annotation-sample-issue-comment),
:global(html.theme-dark .annotation-sample-issue-location),
:global(html.theme-dark .annotation-sample-empty) {
  color: #c4ccdd;
}
</style>
