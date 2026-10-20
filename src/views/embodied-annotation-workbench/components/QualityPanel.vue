<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { WarningFilled, InfoCircleOutlined } from "@ant-design/icons-vue";
import type { QualityIssue } from "@/api/embodied-annotation-workbench/types";
const props = defineProps<{
  issues: QualityIssue[];
  locked: boolean;
  drawer?: boolean;
}>();
const emit = defineEmits<{
  seek: [frame: number];
  resolve: [id: string];
  open: [];
}>();
const { t } = useI18n();
const errors = computed(
  () => props.issues.filter((issue) => issue.level === "error").length,
);
const warnings = computed(
  () => props.issues.filter((issue) => issue.level === "warning").length,
);
// 只有源数据中的人工问题可以标记已处理，动态校验项必须通过修正字段消除。
const rows = computed(() =>
  props.issues.map((issue) => ({
    ...issue,
    className: `qp-issue qp-issue--${issue.level}`,
    canResolve: issue.id.startsWith("issue-"),
  })),
);
/** 定位问题帧，同时让抽屉调用方决定是否关闭。 */
function handleSeek(frame?: number) {
  if (frame !== undefined) emit("seek", frame);
}
/** 人工确认仅作用于预置问题，不绕过时间与必填业务校验。 */
function handleResolve(id: string) {
  emit("resolve", id);
}
/** 展开完整问题清单。 */
function handleOpen() {
  emit("open");
}
</script>
<template>
  <div class="quality-panel flex flex-column gap-16">
    <a-alert
      :type="errors ? 'error' : 'success'"
      show-icon
      :message="
        errors
          ? t('embodiedWorkbench.blockingCount', { count: errors })
          : t('embodiedWorkbench.noIssues')
      "
      :description="
        errors ? t('embodiedWorkbench.qualityDescription') : undefined
      "
    />
    <div class="qp-summary">
      <div class="pd-10 text-center">
        <strong class="font-xl">{{ errors }}</strong
        ><span>{{ t("embodiedWorkbench.blocking") }}</span>
      </div>
      <div class="pd-10 text-center">
        <strong class="font-xl">{{ warnings }}</strong
        ><span>{{ t("embodiedWorkbench.warning") }}</span>
      </div>
      <div class="pd-10 text-center">
        <strong>{{
          t(
            issues.length
              ? "embodiedWorkbench.pending"
              : "embodiedWorkbench.passed",
          )
        }}</strong
        ><span>{{ t("embodiedWorkbench.overall") }}</span>
      </div>
    </div>
    <div
      v-for="issue in rows"
      :key="issue.id"
      :class="issue.className"
      class="flex gap-8 pd-10"
    >
      <WarningFilled
        v-if="issue.level === 'error'"
        class="qp-error"
      /><InfoCircleOutlined v-else class="qp-warning" />
      <div class="flex-1">
        <strong>{{ issue.type }}</strong>
        <p class="m-y-8">{{ issue.message }}</p>
        <div class="flex flex-wrap items-center gap-6">
          <a-tag :color="issue.level === 'error' ? 'error' : 'warning'">{{
            t(
              issue.level === "error"
                ? "embodiedWorkbench.blocking"
                : "embodiedWorkbench.warning",
            )
          }}</a-tag
          ><a-button
            v-if="issue.frame !== undefined"
            type="link"
            @click="handleSeek(issue.frame)"
            >{{
              t("embodiedWorkbench.locateFrame", { frame: issue.frame })
            }}</a-button
          ><a-button
            v-if="issue.canResolve"
            :disabled="locked"
            @click="handleResolve(issue.id)"
            >{{ t("embodiedWorkbench.resolve") }}</a-button
          >
        </div>
      </div>
    </div>
    <a-button v-if="!drawer" block @click="handleOpen">{{
      t("embodiedWorkbench.openQuality")
    }}</a-button>
  </div>
</template>
<style scoped>
.qp-summary {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.qp-summary > div {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  background: var(--dm-fill-4);
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
}
.qp-summary span,
.qp-issue p {
  color: var(--dm-text-2);
}
.qp-issue {
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
}
.qp-issue--error {
  background: var(--dm-error-bg);
  border-color: var(--dm-error-border);
}
.qp-issue--warning {
  background: var(--dm-warning-bg);
  border-color: var(--dm-warning-border);
}
.qp-error {
  color: var(--dm-error);
}
.qp-warning {
  color: var(--dm-warning);
}
</style>
