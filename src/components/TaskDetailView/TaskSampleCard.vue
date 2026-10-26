<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { PictureOutlined } from "@ant-design/icons-vue";
import type { TaskDetailSample } from "@/api/task";

const props = defineProps<{ sample: TaskDetailSample }>();

const { t } = useI18n();

// 数量为 0 的标签不展示，避免满屏 0 值标签干扰阅读。
const showManualTag = computed(() => props.sample.manualCount > 0);
const showAiTag = computed(() => props.sample.aiCount > 0);
const showIssueTag = computed(() => props.sample.issueCount > 0);
</script>

<template>
  <article class="task-sample-card">
    <!-- 样本缩略图暂无真实图片数据，先以占位图展示，接口接入后替换。 -->
    <div class="tsc-preview" aria-hidden="true">
      <PictureOutlined />
    </div>
    <div class="tsc-body">
      <h3 class="tsc-name">{{ sample.name }}</h3>
      <div class="tsc-tags">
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
}
.tsc-preview {
  display: flex;
  height: 120px;
  align-items: center;
  justify-content: center;
  background: var(--dm-fill-4);
  color: var(--dm-text-3);
  font-size: 28px;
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
