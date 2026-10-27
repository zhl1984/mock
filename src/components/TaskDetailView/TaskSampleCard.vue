<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { PictureOutlined } from "@ant-design/icons-vue";
import type { TaskDetailSample } from "@/api/task";

const props = defineProps<{ sample: TaskDetailSample }>();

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
