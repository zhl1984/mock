<template>
  <CommonQcHistory
    v-bind="attrs"
    :key="panelKey"
    :loading="initialLoading"
    :review-enabled="true"
    :review-current="showCurrent ? views.current : null"
    :review-groups="views.groups"
    :review-loading="reviewLoading && !initialLoading"
    title-key="scenarioIframeLayout.reviewComments"
    :show-sample-comment="true"
    @sample-comment="handleSampleComment"
    @close="handleClose"
    @review-query="handleReviewQuery"
    @review-select="handleReviewSelect"
    @review-delete="handleReviewDelete"
  />
</template>

<script setup lang="ts">
import {
  computed,
  useAttrs,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { message } from "ant-design-vue";

import { scenarioIframeApi } from "@/views/scenario-iframe/api";
import type { ScenarioIframeQualityReviewRecords } from "@/views/scenario-iframe/api";

import type { ScenarioRegisterMessageHandler } from "../../type";
import {
  buildQualityReviewViews,
  type QualityAnnotationTarget,
  type QualityReviewQuery,
  type QualityReviewRow,
} from "../../templates/qualityReview";
import CommonQcHistory from "../common/QcHistory.vue";

/** 历史接口仍按页返回。面板一次取完，每页条数只用于减少往返。 */
const HISTORY_PAGE_SIZE = 100;

/** 宿主要求重读正在审核和历史：保存成功、审核成功或重新显示已创建的 iframe。 */
const QUALITY_HISTORY_REFRESH = "QUALITY_HISTORY_REFRESH";
/** 宿主同步当前画布框，用来判断批注目标是否已经删除。 */
const QUALITY_TARGET_INDEX = "QUALITY_TARGET_INDEX";

/** 从路由参数中提取单值 ID，数组参数只采用第一项。 */
function getRouteId(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/**
 * 按当前筛选把历史分组逐页取完。
 * 正在审核区域只采用第一页响应，它本身不受分页影响。
 */
async function loadAllReviewRecords(
  taskId: string,
  itemId: string,
  query: QualityReviewQuery,
): Promise<ScenarioIframeQualityReviewRecords> {
  const filters = {
    ...(itemId ? { itemId } : {}),
    ...(query.keyword ? { keyword: query.keyword } : {}),
    ...(query.issueLevel ? { issueLevel: query.issueLevel } : {}),
  };
  const first = await scenarioIframeApi.getQualityRecords(taskId, {
    ...filters,
    pageNo: 1,
    pageSize: HISTORY_PAGE_SIZE,
  });
  const groups = [...first.history.list];
  let pageNo = 1;
  while (groups.length < first.history.total) {
    pageNo += 1;
    const next = await scenarioIframeApi.getQualityRecords(taskId, {
      ...filters,
      pageNo,
      pageSize: HISTORY_PAGE_SIZE,
    });
    if (next.history.list.length === 0) break;
    groups.push(...next.history.list);
  }
  return {
    ...first,
    history: {
      ...first.history,
      pageNo: 1,
      pageSize: Math.max(groups.length, 1),
      list: groups,
    },
  };
}

/** 只收下宿主索引里能参与比对的框，缺字段的条目不拿来判删除。 */
function readTargets(payload: unknown): QualityAnnotationTarget[] | null {
  if (!payload || typeof payload !== "object") return null;
  const targets = (payload as { targets?: unknown }).targets;
  if (!Array.isArray(targets)) return null;
  return targets.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as {
      annotationObjectId?: unknown;
      trackId?: unknown;
    };
    const annotationObjectId =
      typeof row.annotationObjectId === "number"
        ? row.annotationObjectId
        : null;
    const trackId = typeof row.trackId === "string" ? row.trackId : null;
    return [{ annotationObjectId, trackId }];
  });
}

defineOptions({ name: "EmbodiedQcHistory", inheritAttrs: false });
const attrs = useAttrs();
const emit = defineEmits<{
  "annotation-activate": [
    payload: {
      locate: "quality";
      annotationObjectId: number | null;
      trackId: string | null;
      openProperty: boolean;
    },
  ];
  "issue-removed": [payload: { issueId: number }];
  "targets-request": [payload: Record<string, never>];
  "sample-comment": [draft?: unknown];
  close: [];
}>();
const route = useRoute();
const { t } = useI18n();
const records = shallowRef<ScenarioIframeQualityReviewRecords | null>(null);
const targets = shallowRef<QualityAnnotationTarget[] | null>(null);
const initialLoading = shallowRef(true);
const reviewLoading = shallowRef(false);
const query = shallowRef<QualityReviewQuery>({ keyword: "", pageNo: 1 });
let loadSerial = 0;
const registerMessageHandler = attrs.registerMessageHandler as
  | ScenarioRegisterMessageHandler
  | undefined;
// 只有质检工作台布局展示正在审核。qc-history 仍只看归档记录。
const showCurrent = computed(() => route.query.layoutId === "qc");
// 切样本时重建公共列表，搜索框与重置后的查询条件保持一致。
const panelKey = computed(() =>
  JSON.stringify([
    getRouteId(route.params.taskId),
    getRouteId(route.params.itemId),
  ]),
);
const views = computed(() =>
  records.value
    ? buildQualityReviewViews(records.value, targets.value, t)
    : { current: null, groups: [] },
);

/** 读取当前样本的正在审核和历史分组。后返回的请求不能覆盖新的筛选条件。 */
async function loadData() {
  const serial = ++loadSerial;
  const taskId = getRouteId(route.params.taskId);
  const itemId = getRouteId(route.params.itemId);
  // 缺少样本时不能把查询扩大到整个任务。
  if (!taskId || !itemId) {
    initialLoading.value = false;
    reviewLoading.value = false;
    return;
  }
  reviewLoading.value = true;
  try {
    const result = await loadAllReviewRecords(taskId, itemId, query.value);
    if (serial !== loadSerial) return;
    records.value = result;
  } catch (error) {
    if (serial !== loadSerial) return;
    records.value = null;
    message.error(
      error instanceof Error
        ? error.message
        : t("scenarioIframeLayout.loadFailed"),
    );
  } finally {
    if (serial === loadSerial) {
      reviewLoading.value = false;
      initialLoading.value = false;
    }
  }
}

/** 搜索和级别只影响历史，正在审核仍随同一次查询完整返回。 */
function handleReviewQuery(next: QualityReviewQuery) {
  query.value = next;
  void loadData();
}

/** 标题栏和正在审核里的样本批注都通知宿主打开弹窗，并带上已有草稿。 */
function handleSampleComment(draft?: unknown) {
  emit("sample-comment", draft);
}

/** 关闭按钮交给宿主收起右栏，不在面板内自行销毁 iframe。 */
function handleClose() {
  emit("close");
}

/** 有框 ID 时让宿主选中该框；只有对象 ID 时由宿主选首框。 */
function handleReviewSelect(payload: {
  row: QualityReviewRow;
  openProperty: boolean;
}) {
  emit("annotation-activate", {
    locate: "quality",
    annotationObjectId: payload.row.annotationObjectId,
    trackId: payload.row.trackId,
    openProperty: payload.openProperty,
  });
}

/** 删除正在审核的问题后刷新两个区域，并通知属性面板清掉对应回填。 */
async function handleReviewDelete(row: QualityReviewRow) {
  const taskId = getRouteId(route.params.taskId);
  if (!taskId || !views.value.current?.editable) return;
  try {
    await scenarioIframeApi.deleteQualityIssue(taskId, row.id);
    emit("issue-removed", { issueId: row.id });
    await loadData();
  } catch (error) {
    message.error(
      error instanceof Error ? error.message : t("scenarioQuality.saveFailed"),
    );
  }
}

// 宿主复用已创建的 iframe 时只切换显隐，必须按消息重新读取，避免展示旧记录。
const unregisterRefresh = registerMessageHandler?.((incoming) => {
  if (incoming.source !== "scenario") return;
  if (incoming.type === QUALITY_TARGET_INDEX) {
    const nextTargets = readTargets(incoming.payload);
    if (nextTargets) targets.value = nextTargets;
    return;
  }
  if (incoming.type !== QUALITY_HISTORY_REFRESH) return;
  void loadData();
});

onMounted(() => {
  void loadData();
  // 面板就绪后再要一次框索引，避免 iframe 创建完成前发出的索引丢失。
  emit("targets-request", {});
});
// 复用 iframe 切样本时清理旧索引和筛选，重新向宿主请求当前目标。
watch(
  () => [route.params.taskId, route.params.itemId],
  () => {
    records.value = null;
    targets.value = null;
    query.value = { keyword: "", pageNo: 1 };
    initialLoading.value = true;
    void loadData();
    emit("targets-request", {});
  },
);
onBeforeUnmount(() => {
  loadSerial += 1;
  unregisterRefresh?.();
});
</script>
