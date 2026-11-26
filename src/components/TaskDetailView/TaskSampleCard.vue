<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { PictureOutlined } from "@ant-design/icons-vue";
import type {
  TaskDetailInfo,
  TaskDetailSample,
  TaskDetailSampleStatus,
} from "@/api/task";

const props = defineProps<{
  sample: TaskDetailSample;
  /** 任务类型：标注任务展示人工/AI 数量标签，审核任务展示审核状态与问题数标签。 */
  taskType: TaskDetailInfo["type"];
}>();

const emit = defineEmits<{
  /** 点击卡片进入该样本对应的工作台。 */
  open: [sample: TaskDetailSample];
}>();

const { t } = useI18n();

/** 将点击事件连同样本交给父页面处理工作台跳转。 */
function handleOpen() {
  emit("open", props.sample);
}

// 数量为 0 的标签不展示，避免满屏 0 值标签干扰阅读。
const showManualTag = computed(() => props.sample.manualCount > 0);
const showAiTag = computed(() => props.sample.aiCount > 0);
const showIssueTag = computed(() => props.sample.issueCount > 0);

/** 审核样本状态标签映射：文案复用标签页键，颜色按已审核绿/未审核灰/返修审核蓝区分。 */
const REVIEW_SAMPLE_TAGS: Partial<
  Record<TaskDetailSampleStatus, { color: string; labelKey: string }>
> = {
  REVIEWED: {
    color: "success",
    labelKey: "taskManagement.taskDetail.samples.tabs.reviewed",
  },
  UNREVIEWED: {
    color: "default",
    labelKey: "taskManagement.taskDetail.samples.tabs.unreviewed",
  },
  REWORK_REVIEW: {
    color: "processing",
    labelKey: "taskManagement.taskDetail.samples.tabs.reworkReview",
  },
};

/** 审核样本当前状态标签；未匹配状态不展示（依赖 API 层枚举校验兜底）。 */
const reviewStatusTag = computed(
  () => REVIEW_SAMPLE_TAGS[props.sample.status] ?? null,
);

// 缩略图加载失败后回退占位图；样本切换或地址变化时允许重新加载。
const imageFailed = ref(false);
watch(
  () => props.sample.thumbnailUrl,
  () => {
    imageFailed.value = false;
  },
);

/** 缩略图加载失败时回退占位图标。 */
function handleImageError() {
  imageFailed.value = true;
}
</script>

<template>
  <article class="task-sample-card" @click="handleOpen">
    <!-- 后端缩略图未就绪（地址为空）或加载失败时回退占位图标。 -->
    <div class="tsc-preview">
      <img
        v-if="sample.thumbnailUrl && !imageFailed"
        class="tsc-image"
        :src="sample.thumbnailUrl"
        :alt="sample.name"
        @error="handleImageError"
      />
      <PictureOutlined v-else aria-hidden="true" />
    </div>
    <div class="tsc-body">
      <h3 class="tsc-name">{{ sample.name }}</h3>
      <div class="tsc-tags">
        <!-- 审核任务：审核状态标签 + 问题数标签（数量为 0 不展示）。 -->
        <template v-if="taskType === 'review'">
          <a-tag v-if="reviewStatusTag" :color="reviewStatusTag.color">{{
            t(reviewStatusTag.labelKey)
          }}</a-tag>
          <a-tag v-if="showIssueTag" color="error">
            {{ t("taskManagement.taskDetail.samples.tagIssue") }}
            {{ sample.issueCount }}
          </a-tag>
        </template>
        <!-- 标注任务：人工/AI/问题数量标签，数量为 0 不展示。 -->
        <template v-else>
          <a-tag v-if="showManualTag" color="success">
            {{ t("taskManagement.taskDetail.samples.tagManual") }}
            {{ sample.manualCount }}
          </a-tag>
          <a-tag v-if="showAiTag" color="processing">
            {{ t("taskManagement.taskDetail.samples.tagAi") }}
            {{ sample.aiCount }}
          </a-tag>
          <a-tag v-if="showIssueTag" color="error">
            {{ t("taskManagement.taskDetail.samples.tagIssue") }}
            {{ sample.issueCount }}
          </a-tag>
        </template>
      </div>
    </div>
  </article>
</template>

<style scoped lang="less">
.task-sample-card {
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
  cursor: pointer;
}
.tsc-preview {
  display: flex;
  height: 120px;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--dm-fill-4);
  color: var(--dm-text-3);
  font-size: 28px;
}
.tsc-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.tsc-body {
  padding: 12px;
}
.tsc-name {
  margin: 0;
  overflow: hidden;
  color: var(--dm-text);
  font-size: 0.14rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tsc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;
}
.tsc-tags :deep(.ant-tag) {
  margin-inline-end: 0;
}
</style>
