<template>
  <div class="road-review-list">
    <CommonQcHistory
      review-enabled
      title-key="scenarioIframeLayout.reviewComments"
      :show-sample-comment="editable"
      :review-current="views.current"
      :review-groups="views.groups"
      :review-loading="loading"
      @close="emit('close')"
      @sample-comment="openSample"
      @review-query="search"
      @review-select="select"
      @review-delete="remove"
    />
    <a-button v-if="loadFailed" class="rrl-retry" @click="load">{{
      t("scenarioQuality.refreshHistory")
    }}</a-button>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { useUserStore } from "@/stores/user";
import CommonQcHistory from "../common/QcHistory.vue";
import {
  scenarioIframeApi,
  type ScenarioIframeQualityReviewRecords,
} from "../../api";
import type {
  QualitySession,
  QualitySessionRecord,
  QualityActionResult,
} from "../common/qualitySession";
import {
  buildQualityReviewViews,
  type QualityAnnotationTarget,
  type QualityReviewQuery,
  type QualityReviewRow,
} from "../../templates/qualityReview";
import {
  canEditRoadIssue,
  loadRoadReviews,
  roadReviewerDisplay,
} from "./roadReview";

const props = defineProps<{
  session: QualitySession;
  targets: QualityAnnotationTarget[] | null;
  refreshKey: number;
  validate: (session: QualitySession) => Promise<void>;
  locate: (
    record: QualitySessionRecord,
    openProperty: boolean,
  ) => Promise<QualityActionResult>;
}>();
const emit = defineEmits<{
  close: [];
  "open-sample": [];
  saved: [issueId: number];
}>();
const { t } = useI18n();
const userStore = useUserStore();
const records = shallowRef<ScenarioIframeQualityReviewRecords | null>(null);
const keyword = ref("");
const loading = ref(true);
const loadFailed = ref(false);
const deleting = ref(false);
let serial = 0;
let mounted = true;
const editable = computed(() =>
  canEditRoadIssue(props.session, records.value?.current ?? null),
);
// 本地按正文过滤完整样本的所有帧、所有分组。宿主索引就绪前保持记录可定位。
const views = computed(() => {
  if (!records.value) return { current: null, groups: [] };
  const view = buildQualityReviewViews(records.value, props.targets, t);
  const matches = (issue: QualityReviewRow) =>
    issue.description.toLocaleLowerCase().includes(keyword.value);
  const current = view.current
    ? {
        ...view.current,
        reviewerName: roadReviewerDisplay(
          records.value.current,
          userStore.user,
          t,
        ),
        editable: editable.value && !deleting.value && !loading.value,
        issues: view.current.issues.filter(matches),
      }
    : null;
  const groups = view.groups
    .map((group) => ({ ...group, issues: group.issues.filter(matches) }))
    .filter((group) => !keyword.value || group.issues.length);
  return { current, groups };
});

/** 按当前冻结的样本加载，放弃已关闭窗口或旧查询的回执。 */
async function load() {
  const op = ++serial;
  loading.value = true;
  loadFailed.value = false;
  try {
    const result = await loadRoadReviews(props.session, () => op === serial);
    if (op === serial) records.value = result;
  } catch (failure) {
    if (op !== serial) return;
    records.value = null;
    loadFailed.value = true;
    message.error(
      failure instanceof Error
        ? failure.message
        : t("scenarioIframeLayout.loadFailed"),
    );
  } finally {
    if (op === serial) loading.value = false;
  }
}
/** 公共输入框已去抖，仅保存当前查询正文。 */
function search(query: QualityReviewQuery) {
  keyword.value = query.keyword.trim().toLocaleLowerCase();
}
/** 当前样本的弹窗由宿主居中打开。 */
function openSample() {
  if (editable.value && !loading.value) emit("open-sample");
}
/** 将真实问题还原为宿主的定位协议；只传权威标注主键，帧号由宿主索引解析。 */
async function select({
  row,
  openProperty,
}: {
  row: QualityReviewRow;
  openProperty: boolean;
}) {
  const session = props.session;
  const data = records.value;
  const issues = openProperty
    ? data?.current?.issues
    : data?.history.list.flatMap((group) => group.issues);
  const issue = issues?.find(
    (item) => item.id === row.id && String(item.itemId) === session.itemId,
  );
  if (!issue || issue.annotationObjectId === null) {
    message.warning(t("scenarioQuality.locate.unavailable"));
    return;
  }
  const id = String(issue.annotationObjectId);
  const record: QualitySessionRecord = {
    dataSource: "real",
    taskId: session.taskId,
    qualityTaskId: session.qualityTaskId,
    itemId: session.itemId,
    itemName: issue.itemName,
    qcId: String(issue.id),
    content: issue.description,
    severity: issue.issueLevel,
    createdAt: issue.createdAt,
    reviewerName: issue.createdByName,
    annotationId: id,
    target: {
      scope: "OBJECT",
      objectId: id,
      objectName: row.targetDisplay,
      annotationIds: [id],
    },
    location: { itemId: session.itemId, annotationObjectId: id },
  };
  // 历史对象问题也需要打开详情，批注写权限由当前审核会话控制。
  const result = await props.locate(record, true);
  if (mounted && result.status !== "success")
    message.warning(t("scenarioQuality.locate." + result.status));
}
/** 删除仅针对当前轮次；失败不移除原行。 */
async function remove(row: QualityReviewRow) {
  if (
    !editable.value ||
    loading.value ||
    deleting.value ||
    !records.value?.current?.issues.some((issue) => issue.id === row.id)
  )
    return;
  deleting.value = true;
  try {
    await props.validate(props.session);
    if (!mounted || !editable.value) return;
    await scenarioIframeApi.deleteQualityIssue(
      props.session.qualityTaskId,
      row.id,
    );
    if (!mounted) return;
    emit("saved", row.id);
    await load();
  } catch (failure) {
    if (mounted)
      message.error(
        failure instanceof Error
          ? failure.message
          : t("scenarioQuality.saveFailed"),
      );
  } finally {
    deleting.value = false;
  }
}
// 数据变化由宿主广播；仅关键字变化时复用完整列表，避免重复分页请求。
watch(() => props.refreshKey, load, { immediate: true });
onBeforeUnmount(() => {
  mounted = false;
  serial++;
});
</script>
<style scoped>
.road-review-list {
  height: 100%;
  position: relative;
}
.rrl-retry {
  position: absolute;
  bottom: 16px;
  left: 16px;
}
.road-review-list :deep(.qch-header) {
  flex-basis: 48px;
  padding: 0 8px 0 12px;
  border-color: var(--dm-border);
}
.road-review-list :deep(.qch-filter-button) {
  display: none;
}
.road-review-list :deep(.sqh-card-header time),
.road-review-list :deep(.sqh-reviewer),
.road-review-list :deep(.sqh-content) {
  font-size: 0.13rem;
}
.road-review-list :deep(.sqh-reviewing) {
  font-weight: 400;
}
</style>
