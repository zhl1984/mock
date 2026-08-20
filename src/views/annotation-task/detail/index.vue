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
  createAnnotationWorkbenchSessionApi,
  failQualityTaskApi,
  getAnnotationTaskDetailApi,
  getAnnotationTaskQualityRecordsApi,
  getAnnotationTaskSamplesApi,
  getAnnotationTaskValidationRecordsApi,
  passQualityTaskApi,
  submitAnnotationTaskQualityApi,
} from "@/api/annotation-task";
import type { AnnotationTaskDetail, AnnotationTaskSample } from "../types";
import SampleCard from "../components/SampleCard.vue";
import { getTaskStatusColor } from "../utils";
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
const samplesLoading = ref(false);
const samplesLoadFailed = ref(false);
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
    const [validationRecords, qualityRecords] = await Promise.all([
      getAnnotationTaskValidationRecordsApi(taskId.value),
      getAnnotationTaskQualityRecordsApi(taskId.value),
    ]);
    detail.value = { ...baseDetail, validationRecords, qualityRecords };
    route.meta.title = baseDetail.displayName;
    await loadSamples();
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}

/** 按服务端分页加载样本，固定默认每页 30 条。 */
async function loadSamples() {
  samplesLoading.value = true;
  samplesLoadFailed.value = false;
  try {
    const result = await getAnnotationTaskSamplesApi(taskId.value, {
      page: samplePage.value,
      pageSize: ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE,
    });
    samples.value = result.list;
    sampleTotal.value = result.total;
    sampleStatistics.value = result.statistics;
  } catch {
    samples.value = [];
    sampleTotal.value = 0;
    sampleStatistics.value = { mustFix: 0, suggestion: 0 };
    samplesLoadFailed.value = true;
  } finally {
    samplesLoading.value = false;
  }
}

/** 打开固定的任务工作台入口；主入口地址由环境配置兼容本地和线上部署。 */
function handleOpenWorkbench() {
  const workbenchUrl = new URL(
    import.meta.env.VITE_PC_TOOL_URL || "/tool/pc/",
    window.location.origin,
  );
  workbenchUrl.searchParams.set("taskId", "1");
  workbenchUrl.searchParams.set("clipId", "21");
  window.open(workbenchUrl.toString(), "_blank", "noopener,noreferrer");
}

/** 打开样本工作台，保留既有会话接口和样本定位逻辑。 */
async function handleOpenSampleWorkbench(sample: AnnotationTaskSample) {
  try {
    const session = await createAnnotationWorkbenchSessionApi(
      taskId.value,
      sample?.id,
    );
    window.open(session.url, "_blank", "noopener,noreferrer");
  } catch {
    message.error(t("annotationTask.feedback.workbenchFailed"));
  }
}

/** 统一处理详情页流程动作确认与请求，具体权限由后端判断。 */
function handleAction(action: "submit" | "pass" | "fail") {
  const copy = {
    submit: {
      title: t("annotationTask.confirm.submitTitle"),
      content: t("annotationTask.confirm.submitContent"),
      okText: t("annotationTask.actions.submitQuality"),
      danger: false,
    },
    pass: {
      title: t("annotationTask.confirm.passTitle"),
      content: t("annotationTask.confirm.passContent"),
      okText: t("annotationTask.actions.pass"),
      danger: false,
    },
    fail: {
      title: t("annotationTask.confirm.failTitle"),
      content: t("annotationTask.confirm.failContent"),
      okText: t("annotationTask.actions.fail"),
      danger: true,
    },
  }[action];
  Modal.confirm({
    icon: h(ExclamationCircleOutlined),
    title: copy.title,
    content: copy.content,
    okText: copy.okText,
    okType: copy.danger ? "danger" : "primary",
    cancelText: t("annotationTask.actions.cancel"),
    onOk: async () => {
      actionLoading.value = true;
      try {
        if (action === "submit")
          await submitAnnotationTaskQualityApi(taskId.value);
        if (action === "pass") await passQualityTaskApi(taskId.value);
        if (action === "fail") await failQualityTaskApi(taskId.value);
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
  void loadSamples();
}

/** 根据状态展示详情操作按钮。 */
const canSubmitQuality = computed(
  () =>
    detail.value?.status === "annotating" ||
    detail.value?.status === "reworking",
);
const canQualityReview = computed(
  () => detail.value?.status === "qualityChecking",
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
              <a-tag :color="getTaskStatusColor(detail.status)">{{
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
              @click="handleAction('submit')"
              >{{ t("annotationTask.actions.submitQuality") }}</a-button
            >
            <template v-if="canQualityReview"
              ><a-button
                type="primary"
                :loading="actionLoading"
                @click="handleAction('pass')"
                >{{ t("annotationTask.actions.pass") }}</a-button
              ><a-button
                danger
                :loading="actionLoading"
                @click="handleAction('fail')"
                >{{ t("annotationTask.actions.fail") }}</a-button
              ></template
            >
          </div>
        </div>
        <div class="annotation-task-hero-meta">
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
        <div
          v-if="detail.reviewLabelScope.length"
          class="annotation-task-review-scope annotation-task-review-scope--hero"
        >
          <span class="annotation-task-review-label"
            >{{ t("annotationTask.detail.reviewScope") }}：</span
          >
          <a-tag
            v-for="label in detail.reviewLabelScope"
            :key="label.id"
            color="blue"
            >{{ label.name }}</a-tag
          >
        </div>
      </a-card>

      <div class="annotation-task-summary-grid m-t-16">
        <a-card :bordered="false" class="annotation-task-summary-card">
          <div class="annotation-task-summary-label">
            {{ t("annotationTask.detail.roundInfo") }}
          </div>
          <div class="annotation-task-summary-value">
            {{ detail.roundInfo?.name || "--" }} ·
            {{
              t("annotationTask.detail.roundProgress", {
                current: detail.roundInfo?.current || 0,
                total: detail.roundInfo?.total || 0,
              })
            }}
          </div>
          <div class="annotation-task-summary-description">
            {{
              detail.roundInfo?.description ||
              t("annotationTask.detail.roundDescription")
            }}
          </div>
        </a-card>
        <a-card :bordered="false" class="annotation-task-summary-card">
          <div class="annotation-task-summary-label">
            {{ t("annotationTask.detail.checkScope") }}
          </div>
          <div class="annotation-task-summary-value">
            {{ detail.checkScope?.name || "--" }}
          </div>
          <div class="annotation-task-summary-description">
            {{ detail.checkScope?.description || "--" }}
          </div>
        </a-card>
      </div>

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
        <a-spin :spinning="samplesLoading">
          <div class="annotation-task-sample-grid">
            <SampleCard
              v-for="sample in samples"
              :key="sample.id"
              :sample="sample"
              @open="handleOpenSampleWorkbench"
            />
          </div>
        </a-spin>
        <a-result
          v-if="samplesLoadFailed"
          status="error"
          :title="t('annotationTask.detail.samplesLoadFailed')"
        >
          <template #extra
            ><a-button type="primary" @click="loadSamples">{{
              t("annotationTask.actions.retry")
            }}</a-button></template
          >
        </a-result>
        <a-empty
          v-else-if="!samplesLoading && samples.length === 0"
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
              </div>
              <div class="annotation-task-rule-box">
                <div class="annotation-task-rule-title">
                  {{ record.ruleName }}
                  <span
                    v-if="record.ruleVersion"
                    class="annotation-task-rule-version"
                    >{{ record.ruleVersion }}</span
                  >
                </div>
                <div class="annotation-task-rule-summary">
                  {{ record.summary }}
                </div>
                <div class="annotation-task-rule-meta">
                  <span>{{ t("annotationTask.detail.matchedSamples") }}</span>
                  <SampleCard
                    v-for="sample in record.issueSamples || []"
                    :key="sample.id"
                    :sample="sample"
                    compact
                    @open="handleOpenSampleWorkbench"
                  />
                  <span class="annotation-task-evidence-label">{{
                    t("annotationTask.detail.evidenceObjects")
                  }}</span>
                  <a-tag
                    v-for="evidence in record.evidenceObjects || []"
                    :key="evidence"
                    color="blue"
                    >{{ evidence }}</a-tag
                  >
                </div>
              </div>
            </article>
          </div>
        </a-card>
        <a-card :bordered="false" class="annotation-task-record-card">
          <template #title
            ><div class="annotation-task-section-heading">
              <div>
                <div class="annotation-task-section-title">
                  {{ t("annotationTask.detail.qualityRecords") }}
                </div>
                <div class="annotation-task-section-description">
                  {{ t("annotationTask.detail.qualityDescription") }}
                </div>
              </div>
              <span class="annotation-task-record-count">{{
                t("annotationTask.detail.recordCount", {
                  count: detail.qualityRecords.length,
                })
              }}</span>
            </div></template
          >
          <a-empty
            v-if="detail.qualityRecords.length === 0"
            :description="t('annotationTask.detail.qualityEmpty')"
          />
          <div v-else class="annotation-task-quality-list">
            <article
              v-for="record in detail.qualityRecords"
              :key="record.id"
              class="annotation-task-quality-record"
            >
              <div class="annotation-task-quality-top">
                <strong>{{ formatDateTime(record.submittedAt) }}</strong
                ><span class="annotation-task-quality-people">
                  {{ t("annotationTask.detail.submitter") }}：{{
                    record.submitterName || t("annotationTask.unassigned")
                  }}
                  / {{ t("annotationTask.detail.reviewer") }}：{{
                    record.reviewerName || t("annotationTask.unassigned")
                  }} </span
                ><a-tag
                  :color="record.result === 'passed' ? 'success' : 'error'"
                  >{{
                    record.result === "passed"
                      ? t("annotationTask.detail.passed")
                      : t("annotationTask.detail.failed")
                  }}</a-tag
                >
              </div>
              <div
                v-if="record.issueSamples.length"
                class="annotation-task-quality-samples"
              >
                <SampleCard
                  v-for="sample in record.issueSamples"
                  :key="sample.id"
                  :sample="sample"
                  compact
                  @open="handleOpenSampleWorkbench"
                />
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
.annotation-task-summary-card {
  border: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
.annotation-task-summary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.annotation-task-summary-card :deep(.ant-card-body) {
  min-height: 132px;
  padding: 24px;
}
.annotation-task-summary-label,
.annotation-task-section-description {
  color: var(--dm-text-3);
}
.annotation-task-summary-value {
  margin-top: 6px;
  color: var(--dm-text);
  font-size: 0.16rem;
  font-weight: 600;
}
.annotation-task-summary-description {
  margin-top: 4px;
  color: var(--dm-text-3);
  font-size: 0.13rem;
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
.annotation-task-review-scope--hero {
  margin-top: 18px;
  padding: 10px 14px;
  border-radius: 6px;
  background: var(--dm-fill-4);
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
.annotation-task-info-card,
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
.annotation-task-rule-version {
  margin-left: 8px;
  color: var(--dm-text-3);
  font-size: 0.12rem;
  font-weight: 400;
}
.annotation-task-rule-summary {
  margin-top: 8px;
  color: var(--dm-text-2);
  font-size: 0.13rem;
}
.annotation-task-quality-people {
  color: var(--dm-text-2);
  font-size: 0.13rem;
  white-space: nowrap;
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
.annotation-task-evidence-label {
  margin-left: 12px;
}
.annotation-task-quality-record {
  padding: 8px 0;
  border-bottom: 1px solid var(--dm-border-2);
}
.annotation-task-quality-record:last-child {
  border-bottom: 0;
}
.annotation-task-quality-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  white-space: nowrap;
}
.annotation-task-quality-samples {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 8px;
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
  .annotation-task-summary-grid {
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
