<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  ArrowLeftOutlined,
  ExclamationCircleOutlined,
  LinkOutlined,
} from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";

import {
  ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE,
  getAnnotationTaskDetailApi,
  getAnnotationTaskValidationRecordsApi,
  submitAnnotationTaskQualityApi,
} from "@/api/annotation-task";
import type { AnnotationTaskDetail, AnnotationTaskSample } from "../types";
import SampleCard from "../components/SampleCard.vue";
import { getTaskStatusTagStyle } from "../utils";
import { formatDate, formatDateTime } from "@/utils/format";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const taskId = computed(() => String(route.params.id ?? ""));
const detail = ref<AnnotationTaskDetail | null>(null);
const samples = ref<AnnotationTaskSample[]>([]);
const samplePage = ref(1);
const sampleTotal = ref(0);
const sampleStatistics = ref({ mustFix: 0, suggestion: 0 });
const loading = ref(true);
const loadFailed = ref(false);
const actionLoading = ref(false);

/** 加载详情顶部及记录信息。 */
async function loadDetail() {
  loading.value = true;
  loadFailed.value = false;
  // 切换任务后先清除旧标题，避免加载失败时保留上一任务名称。
  route.meta.title = undefined;
  try {
    const baseDetail = await getAnnotationTaskDetailApi(taskId.value);
    const validationRecords = await getAnnotationTaskValidationRecordsApi(
      taskId.value,
    );
    detail.value = { ...baseDetail, validationRecords };
    route.meta.title = baseDetail.displayName;
    updateSamplePage();
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}

/** 在详情接口返回的样本集合上分页，避免伪造独立样本接口。 */
function updateSamplePage() {
  const allSamples = detail.value?.samples ?? [];
  const start =
    (samplePage.value - 1) * ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE;
  samples.value = allSamples.slice(
    start,
    start + ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE,
  );
  sampleTotal.value = allSamples.length;
  sampleStatistics.value = {
    mustFix: allSamples.filter((sample) => sample.issueLevel === "mustFix")
      .length,
    suggestion: allSamples.filter(
      (sample) => sample.issueLevel === "suggestion",
    ).length,
  };
}

/** 使用当前任务及首个样本打开工作台，避免固定测试 ID。 */
function handleOpenWorkbench() {
  const workbenchUrl = new URL(
    import.meta.env.VITE_PC_TOOL_URL || "/tool/pc/",
    window.location.origin,
  );
  workbenchUrl.searchParams.set("taskId", taskId.value);
  const firstSample = detail.value?.samples[0];
  if (firstSample) workbenchUrl.searchParams.set("clipId", firstSample.id);
  window.open(workbenchUrl.toString(), "_blank", "noopener,noreferrer");
}

/** 使用样本 ID 定位打开工作台；具体任务和样本关系由工作台接口解析。 */
function handleOpenSampleWorkbench(sample: AnnotationTaskSample) {
  const workbenchUrl = new URL(
    import.meta.env.VITE_PC_TOOL_URL || "/tool/pc/",
    window.location.origin,
  );
  workbenchUrl.searchParams.set("taskId", taskId.value);
  workbenchUrl.searchParams.set("clipId", sample.id);
  window.open(workbenchUrl.toString(), "_blank", "noopener,noreferrer");
}

/** 统一处理提交质检确认，任务状态由后端接口决定。 */
function handleSubmitQuality() {
  Modal.confirm({
    icon: h(ExclamationCircleOutlined),
    title: t("annotationTask.confirm.submitTitle"),
    content: t("annotationTask.confirm.submitContent"),
    okText: t("annotationTask.actions.submitQuality"),
    okType: "primary",
    cancelText: t("annotationTask.actions.cancel"),
    onOk: async () => {
      actionLoading.value = true;
      try {
        await submitAnnotationTaskQualityApi(taskId.value);
        message.success(t("annotationTask.feedback.actionSuccess"));
        await loadDetail();
      } catch {
        message.error(t("annotationTask.feedback.actionFailed"));
      } finally {
        actionLoading.value = false;
      }
    },
  });
}

/** 返回标注任务列表。 */
function handleBack() {
  void router.push({ name: "annotation-task" });
}

/** 翻页后仅请求当前样本页。 */
function handleSamplePageChange(page: number) {
  samplePage.value = page;
  updateSamplePage();
}

/** 将规则校验结果映射为页面文案，未知状态保留原值。 */
function getValidationResultText(result: string): string {
  const resultMap: Record<string, string> = {
    processing: "处理中",
    passed: "通过",
    failed: "失败",
    error: "异常",
  };
  return resultMap[result] ?? result;
}

/** 根据状态展示详情操作按钮。 */
const canSubmitQuality = computed(
  () =>
    detail.value?.status === "annotating" ||
    detail.value?.status === "reworking",
);
onMounted(() => {
  void loadDetail();
});

onBeforeUnmount(() => {
  // 离开详情页时清理共享路由元数据，避免动态标题污染后续页面。
  route.meta.title = undefined;
});

watch(taskId, (nextTaskId, previousTaskId) => {
  // 同一详情组件切换任务时清理旧样本，避免短暂展示上一个任务的数据。
  if (nextTaskId && nextTaskId !== previousTaskId) {
    detail.value = null;
    samples.value = [];
    samplePage.value = 1;
    void loadDetail();
  }
});
</script>

<template>
  <main class="annotation-task-detail-page">
    <a-result
      v-if="loadFailed"
      status="404"
      :title="t('annotationTask.detail.loadFailed')"
      ><template #extra
        ><a-button @click="handleBack">{{
          t("annotationTask.actions.back")
        }}</a-button></template
      ></a-result
    >
    <template v-else-if="detail">
      <a-card :bordered="false" class="annotation-task-hero-card">
        <div class="annotation-task-detail-header flex-between gap-16">
          <div>
            <a-button
              type="link"
              class="annotation-task-back"
              @click="handleBack"
              ><ArrowLeftOutlined />{{
                t("annotationTask.actions.back")
              }}</a-button
            >
            <div class="annotation-task-eyebrow font-xs m-t-12">
              {{ t("annotationTask.detail.eyebrow") }}
            </div>
            <div class="flex items-center gap-8 flex-wrap m-t-8">
              <h1 class="annotation-task-detail-title font-xxl">
                {{ detail.displayName }}
              </h1>
              <a-tag :style="getTaskStatusTagStyle(detail.status)">{{
                t(`annotationTask.status.${detail.status}`)
              }}</a-tag>
            </div>
          </div>
          <div
            class="annotation-task-detail-actions flex items-center gap-8 flex-wrap"
          >
            <a-button :loading="actionLoading" @click="handleOpenWorkbench()"
              ><LinkOutlined />{{
                t("annotationTask.actions.workbench")
              }}</a-button
            >
            <a-button
              v-if="canSubmitQuality"
              type="primary"
              :loading="actionLoading"
              @click="handleSubmitQuality"
              >{{ t("annotationTask.actions.submitQuality") }}</a-button
            >
          </div>
        </div>
        <div class="annotation-task-hero-meta">
          <span>{{ detail.projectCode || "--" }}</span>
          <span v-if="detail.batchNo !== undefined">
            {{ t("annotationTask.detail.batchNo", { count: detail.batchNo }) }}
          </span>
          <span>{{
            detail.assigneeName || t("annotationTask.unassigned")
          }}</span>
          <span
            >{{ t("annotationTask.detail.sampleCount") }} {{ detail.sampleCount
            }}{{ t("annotationTask.detail.sampleUnit") }}</span
          >
          <span
            >{{ t("annotationTask.detail.startedAtShort") }}
            {{ formatDate(detail.startedAt) }}</span
          >
          <span
            >{{ t("annotationTask.detail.deadlineAtShort") }}
            {{ formatDate(detail.deadlineAt) }}</span
          >
        </div>
      </a-card>

      <a-card :bordered="false" class="annotation-task-samples-card m-t-16">
        <template #title>
          <div class="annotation-task-section-heading">
            <div>
              <div class="annotation-task-section-title">
                {{ t("annotationTask.detail.samples") }}
              </div>
              <div class="annotation-task-section-description">
                {{ t("annotationTask.detail.samplesDescription") }}
              </div>
            </div>
            <div class="annotation-task-sample-statistics">
              <a-tag color="error">{{
                t("annotationTask.detail.mustFixCount", {
                  count: sampleStatistics.mustFix,
                })
              }}</a-tag>
              <a-tag color="warning">{{
                t("annotationTask.detail.suggestionCount", {
                  count: sampleStatistics.suggestion,
                })
              }}</a-tag>
              <span class="annotation-task-sample-total">{{
                t("annotationTask.detail.totalItems", { count: sampleTotal })
              }}</span>
            </div>
          </div>
        </template>
        <a-spin :spinning="false">
          <div class="annotation-task-sample-grid">
            <SampleCard
              v-for="sample in samples"
              :key="sample.id"
              :sample="sample"
              @open="handleOpenSampleWorkbench"
            />
          </div>
        </a-spin>
        <a-empty
          v-if="samples.length === 0"
          :description="t('annotationTask.detail.samplesEmpty')"
        />
        <div
          v-if="sampleTotal > 0"
          class="annotation-task-sample-pagination flex justify-end m-t-16"
        >
          <a-pagination
            :current="samplePage"
            :page-size="ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE"
            :total="sampleTotal"
            :show-size-changer="false"
            @change="handleSamplePageChange"
          />
        </div>
      </a-card>

      <div class="annotation-task-records m-t-16">
        <a-card :bordered="false" class="annotation-task-record-card">
          <template #title
            ><div class="annotation-task-section-heading">
              <div>
                <div class="annotation-task-section-title">
                  {{ t("annotationTask.detail.validationRecords") }}
                </div>
                <div class="annotation-task-section-description">
                  {{ t("annotationTask.detail.validationDescription") }}
                </div>
              </div>
              <span class="annotation-task-record-count">{{
                t("annotationTask.detail.recordCount", {
                  count: detail.validationRecords.length,
                })
              }}</span>
            </div></template
          >
          <a-empty
            v-if="detail.validationRecords.length === 0"
            :description="t('annotationTask.detail.validationEmpty')"
          />
          <div v-else class="annotation-task-validation-list">
            <article
              v-for="record in detail.validationRecords"
              :key="record.id"
              class="annotation-task-validation-record"
            >
              <div class="annotation-task-validation-time">
                {{ formatDateTime(record.submittedAt) }}
                <a-tag
                  :color="
                    record.result === 'passed'
                      ? 'success'
                      : record.result === 'failed'
                        ? 'error'
                        : 'processing'
                  "
                  >{{ getValidationResultText(record.result) }}</a-tag
                >
              </div>
              <div
                v-for="rule in record.rules"
                :key="rule.id"
                class="annotation-task-rule-box"
              >
                <div class="annotation-task-rule-title">{{ rule.name }}</div>
                <div class="annotation-task-rule-summary">
                  {{ rule.description }}
                </div>
                <div
                  v-if="rule.issueSamples.length"
                  class="annotation-task-rule-meta"
                >
                  <span>{{ t("annotationTask.detail.matchedSamples") }}</span>
                  <SampleCard
                    v-for="sample in rule.issueSamples"
                    :key="sample.id"
                    :sample="sample"
                    compact
                    @open="handleOpenSampleWorkbench"
                  />
                </div>
              </div>
            </article>
          </div>
        </a-card>
      </div>
    </template>
    <a-spin v-else :spinning="loading" />
  </main>
</template>

<style scoped lang="less">
.annotation-task-detail-page {
  min-width: 0;
}
.annotation-task-hero-card {
  border: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
.annotation-task-hero-card :deep(.ant-card-body) {
  padding: 26px 32px 22px;
}
.annotation-task-section-description {
  color: var(--dm-text-3);
}
.annotation-task-hero-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 24px;
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--dm-border-2);
  color: var(--dm-text-2);
  font-size: 0.13rem;
}
.annotation-task-detail-header {
  align-items: flex-start;
}
.annotation-task-back {
  padding: 0;
}
.annotation-task-eyebrow {
  color: var(--dm-primary);
  font-weight: 600;
}
.annotation-task-detail-title {
  margin: 0;
  color: var(--dm-text);
}
.annotation-task-samples-card,
.annotation-task-records :deep(.ant-card) {
  border: 1px solid var(--dm-border-2);
}
.annotation-task-samples-card :deep(.ant-card-head),
.annotation-task-record-card :deep(.ant-card-head) {
  min-height: 0;
  padding: 8px 16px;
}
.annotation-task-samples-card > :deep(.ant-card-body),
.annotation-task-record-card > :deep(.ant-card-body) {
  padding: 16px;
}
.annotation-task-record-card
  :deep(.annotation-sample-card--compact > .ant-card-body) {
  padding: 2px 8px;
}
.annotation-task-sample-total {
  color: var(--dm-text-3);
  font-weight: 400;
}
.annotation-task-section-description {
  margin-top: 4px;
  font-size: 0.13rem;
  font-weight: 400;
}
.annotation-task-section-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  min-width: 0;
}
.annotation-task-section-title {
  color: var(--dm-text);
  font-size: 0.16rem;
  font-weight: 400;
  line-height: 1.4;
}
.annotation-task-sample-statistics {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}
.annotation-task-sample-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}
.annotation-task-sample-pagination {
  border-top: 1px solid var(--dm-border-2);
  padding-top: 16px;
}
.annotation-task-records {
  display: grid;
  grid-template-columns: 7fr 3fr;
  gap: 16px;
}
.annotation-task-record-card :deep(.ant-card-head) {
  border-bottom-color: var(--dm-border-2);
}
.annotation-task-record-count {
  flex: 0 0 auto;
  color: var(--dm-text-3);
  font-size: 0.13rem;
  font-weight: 400;
}
.annotation-task-validation-record + .annotation-task-validation-record {
  margin-top: 12px;
}
.annotation-task-validation-time {
  margin-bottom: 8px;
  color: var(--dm-text);
  font-weight: 600;
}
.annotation-task-rule-box {
  padding: 14px 16px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-fill-4);
}
.annotation-task-rule-title {
  color: var(--dm-text);
  font-weight: 600;
}
.annotation-task-rule-summary {
  margin-top: 8px;
  color: var(--dm-text-2);
  font-size: 0.13rem;
}
.annotation-task-rule-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  color: var(--dm-text-3);
  font-size: 0.13rem;
}
@media (width <= 992px) {
  .annotation-task-detail-header {
    flex-direction: column;
  }
  .annotation-task-sample-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .annotation-task-records {
    grid-template-columns: 1fr;
  }
}
@media (width <= 576px) {
  .annotation-task-section-heading {
    flex-direction: column;
    gap: 8px;
  }
  .annotation-task-sample-statistics {
    justify-content: flex-start;
  }
  .annotation-task-sample-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
