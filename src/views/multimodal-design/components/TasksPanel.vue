<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type {
  DesignAction,
  DesignBatch,
  DesignState,
} from "@/api/multimodal-design";
import { sampleIsValid } from "@/api/multimodal-design/domain";
const props = defineProps<{
  state: DesignState;
  busy: boolean;
  dirtyBatchId?: string;
}>();
const emit = defineEmits<{
  action: [action: DesignAction];
  open: [id: string];
}>();
const { t } = useI18n();
/** 展示统计不更改原始批次字段；准入与API复用同一结果校验。 */
// 所有动作状态只读取保存快照，dirtyBatchId 只补充编辑互斥。
// 不将未保存字段并入任务统计或审核准入。
const rows = computed(() =>
  props.state.batches.map((batch) => {
    const success = batch.samples.filter(
      (sample) => sample.status === "success",
    ).length;
    const failed = batch.samples.filter(
      (sample) =>
        sample.status === "failed" ||
        (sample.status === "success" && !sampleIsValid(sample, batch.config)),
    ).length;
    return {
      ...batch,
      success,
      failed,
      total: batch.samples.length,
      // 草稿归属批次禁止外部变更，其他批次仍可继续生成或停止。
      actionLocked: props.busy || props.dirtyBatchId === batch.id,
      // 返回当前工作台始终可用，进入其他批次必须先保存或明确放弃。
      openLocked:
        props.busy ||
        Boolean(props.dirtyBatchId && props.dirtyBatchId !== batch.id),
      percent: Math.round((success / batch.samples.length) * 100),
      canRun: batch.status === "ready",
      canStop: batch.status === "running",
      canResume: batch.status === "stopped",
      canRetry:
        ["generated", "rework", "stopped"].includes(batch.status) && failed > 0,
      // 生成完整且无失败只是业务准入，实际按钮还需满足草稿门禁。
      canSubmit:
        ["generated", "rework"].includes(batch.status) &&
        failed === 0 &&
        success === batch.samples.length,
      canFail: ["ready", "running", "generated", "rework"].includes(
        batch.status,
      ),
      // 返修、审核和正式版本均可查看，但不允许丢弃其他批次草稿。
      canOpen: ["review", "rework", "published"].includes(batch.status),
    };
  }),
);
const colors: Record<DesignBatch["status"], string> = {
  ready: "default",
  running: "processing",
  stopped: "warning",
  generated: "blue",
  review: "purple",
  rework: "error",
  published: "success",
};
/**
 * 所有按钮发送明确业务动作，父组件统一防重与等待保存。
 * 本批次仍有人工草稿时禁止修改其保存快照。
 * 其他批次不因当前草稿而失去生成控制入口。
 */
function handleAction(
  type: "run" | "stop" | "resume" | "retry" | "submit-review",
  batchId: string,
): void {
  // 状态守卫与按钮禁用保持一致，防止旧事件绕过草稿保护。
  if (props.busy || props.dirtyBatchId === batchId) return;
  emit("action", { type, batchId });
}
/**
 * 仅改变当前样例中的一个状态，用来实际验收整批准入阻断。
 * 模拟失败也是快照写入，因此遵循相同的草稿门禁。
 * 不在子组件本地伪造失败或发布状态。
 */
function handleFailure(batch: DesignBatch): void {
  // 模拟失败也会改变保存快照，不能覆盖正在修订的同批次。
  if (props.busy || props.dirtyBatchId === batch.id) return;
  const sample = batch.samples.find((item) => item.status !== "failed");
  if (sample)
    emit("action", {
      type: "simulate-failure",
      batchId: batch.id,
      sampleId: sample.id,
    });
}
/**
 * 返回草稿所在工作台，不改变批次或隐式保存任何字段。
 * 已有草稿时只允许返回它归属的批次。
 * 父页面还会再次守卫选择，避免陈旧事件造成丢失。
 */
function handleOpen(batchId: string): void {
  // 草稿存在时只允许返回其归属批次，父层还会再次校验。
  if (props.busy || (props.dirtyBatchId && props.dirtyBatchId !== batchId))
    return;
  emit("open", batchId);
}
</script>
<template>
  <section class="multimodal-tasks flex-column gap-20">
    <div class="flex-between gap-16 flex-wrap">
      <div>
        <h2 class="font-lg m-0">{{ t("multimodal.tasks.title") }}</h2>
        <p class="mt-description m-t-8 m-b-0">
          {{ t("multimodal.tasks.description") }}
        </p>
      </div>
      <a-button
        type="primary"
        :disabled="!state.trial?.confirmed"
        :loading="busy"
        @click="emit('action', { type: 'create-batch' })"
        >{{ t("multimodal.tasks.create") }}</a-button
      >
    </div>
    <!-- 模拟说明不因切换标签消失，避免把待生成状态误认为真实推理。 -->
    <a-alert
      :message="t('multimodal.tasks.generation')"
      type="info"
      show-icon
    />
    <!-- 从其他标签也能找到草稿入口，不将禁用按钮变成无解释的死路。 -->
    <a-alert
      v-if="dirtyBatchId"
      type="warning"
      show-icon
      :message="t('multimodal.unsavedDraft')"
    >
      <template #action
        ><a-button @click="handleOpen(dirtyBatchId)">{{
          t("multimodal.returnToDraft")
        }}</a-button></template
      >
    </a-alert>
    <!-- 空任务入口沿用已保存配置准入，不为了填充界面自动创建批次。 -->
    <a-empty v-if="!rows.length" :description="t('multimodal.tasks.empty')"
      ><p>{{ t("multimodal.tasks.emptyHint") }}</p></a-empty
    >
    <article v-for="batch in rows" :key="batch.id" class="mt-batch pd-20">
      <header class="flex-between gap-12 flex-wrap">
        <div class="items-center gap-12">
          <strong class="font-md">{{ batch.name }}</strong
          ><a-tag :color="colors[batch.status]">{{
            t(`multimodal.status.${batch.status}`)
          }}</a-tag>
        </div>
        <span class="mt-description"
          >{{ batch.id }} ·
          {{ t("multimodal.version", { version: batch.configVersion }) }}</span
        >
      </header>
      <div class="mt-metrics m-y-20">
        <div>
          <span class="mt-description">{{ t("multimodal.tasks.mode") }}</span>
          <p class="m-t-8 m-b-0">
            {{ t(`multimodal.modes.${batch.config.inputMode}`) }}
          </p>
        </div>
        <div>
          <span class="mt-description">{{
            t("multimodal.tasks.progress")
          }}</span>
          <p class="m-t-8 m-b-0">{{ t("multimodal.tasks.count", batch) }}</p>
        </div>
        <div>
          <span class="mt-description">{{ t("multimodal.tasks.review") }}</span>
          <p class="m-t-8 m-b-0">
            {{
              batch.reviewLevel
                ? t("multimodal.tasks.levels", {
                    level: batch.reviewLevel,
                    total: batch.config.reviewLevels,
                  })
                : t("multimodal.tasks.noReview")
            }}
          </p>
        </div>
      </div>
      <a-progress
        :percent="batch.percent"
        :status="batch.failed ? 'exception' : undefined"
      />
      <a-alert
        v-if="batch.rejection"
        class="m-y-12"
        type="warning"
        :message="t('multimodal.tasks.rejection')"
        :description="batch.rejection"
      />
      <a-alert
        v-if="batch.failed"
        class="m-y-12"
        type="error"
        :message="t('multimodal.tasks.failure')"
      />
      <!-- 控制按钮只互斥草稿归属批次，独立任务仍可生成或停止。 -->
      <footer class="flex gap-8 flex-wrap m-t-16">
        <a-button
          v-if="batch.canRun"
          type="primary"
          :loading="busy"
          :disabled="batch.actionLocked"
          @click="handleAction('run', batch.id)"
          >{{ t("multimodal.tasks.run") }}</a-button
        >
        <a-button
          v-if="batch.canStop"
          :disabled="batch.actionLocked"
          @click="handleAction('stop', batch.id)"
          >{{ t("multimodal.tasks.stop") }}</a-button
        >
        <a-button
          v-if="batch.canResume"
          :disabled="batch.actionLocked"
          @click="handleAction('resume', batch.id)"
          >{{ t("multimodal.tasks.resume") }}</a-button
        >
        <a-button
          v-if="batch.canRetry"
          :disabled="batch.actionLocked"
          @click="handleAction('retry', batch.id)"
          >{{ t("multimodal.tasks.retry") }}</a-button
        >
        <a-button
          v-if="batch.canSubmit"
          type="primary"
          :loading="busy"
          :disabled="batch.actionLocked"
          @click="handleAction('submit-review', batch.id)"
          >{{ t("multimodal.tasks.submit") }}</a-button
        >
        <a-button
          v-if="batch.canOpen"
          :disabled="batch.openLocked"
          @click="handleOpen(batch.id)"
          >{{ t("multimodal.tasks.open") }}</a-button
        >
        <a-button
          v-if="batch.canFail"
          :disabled="batch.actionLocked"
          @click="handleFailure(batch)"
          >{{ t("multimodal.tasks.fail") }}</a-button
        >
      </footer>
    </article>
  </section>
</template>
<style scoped>
/* 批次卡片独立呈现原视频的发布边界，窄屏按内容自然换行。 */
.mt-batch {
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.mt-description {
  color: var(--dm-text-3);
}
.mt-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}
@media (max-width: 720px) {
  .mt-metrics {
    grid-template-columns: 1fr;
  }
}
</style>
