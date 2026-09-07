<template>
  <section class="quality-comment-panel">
    <a-card :bordered="false" class="quality-comment-panel__card">
      <div class="quality-comment-panel__header">
        <div>
          <div class="quality-comment-panel__eyebrow">样本级质检</div>
          <h2 class="quality-comment-panel__title">
            {{ context.taskName || "未命名任务" }}
          </h2>
          <div class="quality-comment-panel__subtitle">
            当前评论与对象选中状态无关，仅关联任务和样本/Clip。
          </div>
        </div>
        <a-tag color="blue">CLIP</a-tag>
      </div>

      <a-descriptions bordered size="small" :column="1">
        <a-descriptions-item label="任务 ID">
          {{ context.taskId || "待宿主传入" }}
        </a-descriptions-item>
        <a-descriptions-item label="作业单元">
          {{ unitText }}
        </a-descriptions-item>
        <a-descriptions-item label="平台来源">
          {{ context.platformSource || "待宿主传入" }}
        </a-descriptions-item>
      </a-descriptions>
    </a-card>

    <QualityCommentEditor
      :content="content"
      :severity="severity"
      :submitting="submitting"
      :error-message="errorMessage"
      placeholder="请输入样本级质检意见"
      @update:content="emit('update:content', $event)"
      @update:severity="emit('update:severity', $event)"
      @submit="emit('submit')"
    />
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import QualityCommentEditor from "./QualityCommentEditor.vue";
import type { QualityCommentContext, QualityCommentSeverity } from "../types";

const props = defineProps<{
  context: QualityCommentContext;
  content: string;
  severity: QualityCommentSeverity;
  submitting?: boolean;
  errorMessage?: string;
}>();

const emit = defineEmits<{
  (event: "update:content", value: string): void;
  (event: "update:severity", value: QualityCommentSeverity): void;
  (event: "submit"): void;
}>();

/** 把 unit 的类型和名称拼成一行，避免模板里写复杂拼接逻辑。 */
const unitText = computed(() => {
  const name = props.context.unit.name || props.context.unit.id || "待宿主传入";
  return `${props.context.unit.type} · ${name}`;
});
</script>

<style scoped lang="less">
.quality-comment-panel {
  display: grid;
  gap: 16px;
}

.quality-comment-panel__card {
  border: 1px solid var(--dm-border-2);
  border-radius: 16px;
  background: linear-gradient(
    180deg,
    rgb(22 119 255 / 6%) 0%,
    transparent 100%
  );
}

.quality-comment-panel__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.quality-comment-panel__eyebrow {
  color: var(--dm-primary);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.quality-comment-panel__title {
  margin-top: 6px;
  color: var(--dm-text);
  font-size: 20px;
  line-height: 1.2;
}

.quality-comment-panel__subtitle {
  margin-top: 8px;
  color: var(--dm-text-3);
  font-size: 13px;
}
</style>
