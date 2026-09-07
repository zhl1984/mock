<template>
  <section class="quality-comment-panel">
    <a-card :bordered="false" class="quality-comment-panel__card">
      <div class="quality-comment-panel__header">
        <div>
          <div class="quality-comment-panel__eyebrow">标签评论</div>
          <h2 class="quality-comment-panel__title">
            {{ context.selectedObject?.labelName || "未选中对象" }}
          </h2>
          <div class="quality-comment-panel__subtitle">
            关联对象、标签和帧信息由宿主只读传入，iframe 不允许改写目标。
          </div>
        </div>
        <a-tag color="gold">OBJECT</a-tag>
      </div>

      <a-descriptions bordered size="small" :column="1">
        <a-descriptions-item label="任务 ID">
          {{ context.taskId || "待宿主传入" }}
        </a-descriptions-item>
        <a-descriptions-item label="作业单元">
          {{ unitText }}
        </a-descriptions-item>
        <a-descriptions-item label="对象 ID">
          {{ context.selectedObject?.id || "待宿主传入" }}
        </a-descriptions-item>
        <a-descriptions-item label="标签">
          {{ labelText }}
        </a-descriptions-item>
        <a-descriptions-item label="帧信息">
          {{ frameText }}
        </a-descriptions-item>
        <a-descriptions-item label="tracingID">
          {{ context.selectedObject?.tracingId || "仅 4D 可用" }}
        </a-descriptions-item>
      </a-descriptions>
    </a-card>

    <QualityCommentEditor
      :content="content"
      :severity="severity"
      :submitting="submitting"
      :error-message="errorMessage"
      placeholder="请输入标签评论"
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

/** 对象级场景把 label / frame / tracing 信息拼成一段只读摘要。 */
const labelText = computed(() => {
  const labelCode = props.context.selectedObject?.labelCode;
  const labelName = props.context.selectedObject?.labelName;
  if (!labelCode && !labelName) return "待宿主传入";
  return [labelCode, labelName].filter(Boolean).join(" · ");
});

/** 帧信息按可读优先级展示，4D 有帧号时优先显示帧号。 */
const frameText = computed(() => {
  const frameId = props.context.frame?.id;
  const frameNo = props.context.frame?.no;
  if (!frameId && frameNo === undefined) return "3D 场景无需帧信息";
  return [frameNo !== undefined ? `#${frameNo}` : undefined, frameId]
    .filter(Boolean)
    .join(" · ");
});

/** 把 unit 的类型和名称拼成一行，方便宿主核对当前作业单元。 */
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
    rgb(250 173 20 / 7%) 0%,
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
  color: #d48806;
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
