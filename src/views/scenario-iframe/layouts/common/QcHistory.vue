<template>
  <section class="qc-history-layout" :class="{ 'qch-compact': compact }">
    <ScenarioPanelLoading
      v-if="props.loading"
      class="qch-panel-loading"
      loading
    />
    <main v-show="!props.loading" class="qch-panel">
      <header v-if="!compact" class="qch-header">
        <h1 class="qch-title font-md font-bold">
          {{ $t(props.titleKey) }}
        </h1>
        <div class="qch-header-actions">
          <a-button
            v-if="sampleCommentVisible"
            class="qch-sample-button font-md"
            :title="$t('scenarioIframeLayout.sampleComment')"
            :aria-label="$t('scenarioIframeLayout.sampleComment')"
            @click="handleSampleComment"
          >
            <CommentOutlined />
          </a-button>
          <a-button
            type="text"
            class="qch-icon-button font-lg"
            :title="$t('scenarioIframeLayout.close')"
            :aria-label="$t('scenarioIframeLayout.close')"
            @click="handleClose"
          >
            <CloseCircleOutlined />
          </a-button>
        </div>
      </header>

      <template v-if="selected">
        <div class="qch-detail-actions gap-8">
          <a-button @click="handleBack">{{
            t("scenarioQuality.backToHistory")
          }}</a-button>
          <a-button
            v-if="canLocate"
            :loading="locating"
            @click="handleLocate"
            >{{ t("scenarioQuality.locateObject") }}</a-button
          >
        </div>
        <CommonQualityPanel class="qch-detail" :record="selected" compact />
      </template>
      <template v-else>
        <div class="qch-toolbar gap-8">
          <a-input
            v-model:value="keyword"
            class="qch-search"
            allow-clear
            :placeholder="searchPlaceholder"
            @press-enter="handleSearchConfirm"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
          <a-button
            v-if="reviewEnabled"
            class="qch-filter-button"
            :title="$t('scenarioIframeLayout.filter')"
            :aria-label="$t('scenarioIframeLayout.filter')"
            @click="handleReviewFilter"
          >
            <FilterOutlined />
          </a-button>
          <a-button
            v-else
            class="qch-filter-button"
            :title="$t('scenarioIframeLayout.filter')"
            :aria-label="$t('scenarioIframeLayout.filter')"
            @click="handleFilter"
          >
            <FilterOutlined />
          </a-button>
          <a-button
            v-if="controlled"
            :loading="queryLoading"
            @click="handleRefresh"
            >{{ t("scenarioQuality.refreshHistory") }}</a-button
          >
        </div>

        <div class="qch-content">
          <div
            v-if="queryLoading || reviewLoading"
            class="qch-loading flex-center h-full"
          >
            <a-spin />
          </div>
          <ScenarioQcHistory
            v-else-if="reviewEnabled"
            review-mode
            :review-current="
              !permissions.review && reviewCurrent
                ? { ...reviewCurrent, editable: false }
                : reviewCurrent
            "
            :review-groups="reviewGroups"
            @select-review="handleReviewSelect"
            @delete-review="handleReviewDelete"
          />
          <div
            v-else-if="loadError"
            class="qch-load-failed"
            aria-hidden="true"
          />
          <a-empty
            v-else-if="searchEmpty"
            :description="t('scenarioIframeLayout.noSearchResults')"
          />
          <ScenarioQcHistory
            v-else
            :items="displayItems"
            :group-by-review="props.groupByReview"
            @select="handleSelect"
          />
        </div>
        <a-pagination
          v-if="!reviewEnabled && controlled && total > 0"
          class="qch-pagination"
          :current="page"
          :page-size="pageSize"
          :total="total"
          :show-size-changer="false"
          @change="handlePageChange"
        />
      </template>
    </main>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { getPanelPermissions } from "./permissions";
import { useRoute } from "vue-router";
import { useSampleCommentPermission } from "./composables/useSampleCommentPermission";
import { useI18n } from "vue-i18n";
import {
  CloseCircleOutlined,
  CommentOutlined,
  FilterOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { message } from "ant-design-vue";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";
import {
  getQualityTargetDisplay,
  type QualityHistoryItem,
  type QualityHistoryRecord,
} from "../../templates/qualityComment";
import type {
  QualityReviewCurrentView,
  QualityReviewGroupView,
  QualityReviewQuery,
  QualityReviewRow,
} from "../../templates/qualityReview";
import { formatDateTime } from "@/utils/format";
import type {
  QualityActionResult,
  QualityDataSource,
  QualitySession,
  QualitySessionRecord,
} from "./qualitySession";
import CommonQualityPanel from "./QualityPanel.vue";
import ScenarioPanelLoading from "./ScenarioPanelLoading.vue";

const props = withDefaults(
  defineProps<{
    /** 展示字段已由接入方预生成，公共外壳只负责面板编排。 */
    items?: QualityHistoryItem[];
    /** 是否合并同一批审核记录；默认逐条展示，由各工作台接入时决定。 */
    groupByReview?: boolean;
    titleKey?: string;
    /** 是否提供样本批注入口；弹窗与保存由接入 SDK 的宿主实现。 */
    showSampleComment?: boolean;
    /** 新调用方显式接入查询；原 items 模式不改变事件和默认行为。 */
    session?: QualitySession;
    dataSource?: QualityDataSource;
    refreshKey?: number;
    compact?: boolean;
    /** 外部适配层的首次业务加载状态，布局和文案由公共面板统一处理。 */
    loading?: boolean;
    /** 使用分组查询结果。旧 items 模式不传，因此 2D 和道路保持原列表。 */
    reviewEnabled?: boolean;
    reviewCurrent?: QualityReviewCurrentView | null;
    reviewGroups?: QualityReviewGroupView[];
    reviewLoading?: boolean;
    locate?: (record: QualitySessionRecord) => Promise<QualityActionResult>;
  }>(),
  {
    items: () => [],
    groupByReview: false,
    titleKey: "scenarioIframeLayout.qualityHistory",
    showSampleComment: false,
    session: undefined,
    dataSource: undefined,
    refreshKey: 0,
    loading: false,
    reviewEnabled: false,
    reviewCurrent: null,
    reviewGroups: () => [],
    reviewLoading: false,
    locate: undefined,
  },
);

const emit = defineEmits<{
  (event: "close"): void;
  (event: "refresh"): void;
  (event: "filter", keyword: string): void;
  (event: "select", record: QualityHistoryRecord): void;
  (
    event: "sample-comment",
    draft?: {
      id: number;
      description: string;
      issueLevel: QualityReviewRow["severity"];
    },
  ): void;
  (event: "review-query", query: QualityReviewQuery): void;
  (
    event: "review-select",
    payload: { row: QualityReviewRow; openProperty: boolean },
  ): void;
  (event: "review-delete", row: QualityReviewRow): void;
}>();

const ScenarioQcHistory = SCENARIO_TEMPLATE_COMPONENTS["qc-history"];
const route = useRoute();
const permissions = computed(() => getPanelPermissions(route));
const { canComment } = useSampleCommentPermission(
  route,
  props.registerMessageHandler,
);
const keyword = ref("");
let reviewKeywordTimer = 0;
const search = computed(() => keyword.value.trim().toLocaleLowerCase());
const { t } = useI18n();
const records = ref<QualitySessionRecord[]>([]);
const page = ref(1);
const pageSize = 10;
const total = ref(0);
const queryLoading = ref(false);
const loadError = ref(false);
const selected = ref<QualitySessionRecord>();
const locating = ref(false);
let queryOperation = 0;
let locateOperation = 0;
/** 数据源存在即隔离旧 items 路径，初始化期间不展示其他会话数据。 */
const controlled = computed(() => Boolean(props.session || props.dataSource));
const searchPlaceholder = computed(() =>
  t(
    controlled.value
      ? "scenarioQuality.searchLoadedHistory"
      : "scenarioIframeLayout.searchComment",
  ),
);
/** 搜索只过滤当前已加载页，不将本地匹配伪称服务端全量搜索。 */
const displayItems = computed<QualityHistoryItem[]>(() => {
  if (!controlled.value)
    return props.items.filter((item) => matchesHistory(item.record));
  return records.value
    .filter((record) => matchesHistory(record, record.itemName))
    .map((record) => ({
      record,
      createdAtDisplay: formatDateTime(record.createdAt),
      targetDisplay:
        record.target.scope === "SAMPLE"
          ? record.itemName
          : `${record.itemName} / ${getQualityTargetDisplay(record.target)}`,
      severityDisplay: t(
        record.severity === "MUST_FIX"
          ? "scenarioQuality.mustFix"
          : "scenarioQuality.suggestion",
      ),
      severityColor: record.severity === "MUST_FIX" ? "red" : "gold",
      objectDeleted:
        record.target.scope === "OBJECT" && record.objectExists === false,
      // 无审核分组身份的调试意见逐条展示，不按同名审核人误合并。
      groupKey: record.qcId,
    }));
});
const searchEmpty = computed(
  () => Boolean(search.value) && !displayItems.value.length,
);

/** 根据原始记录匹配正文、目标名称和审核人，不改写展示字段或定位记录。 */
function matchesHistory(record: QualityHistoryRecord, itemName = "") {
  if (!search.value) return true;
  const targetNames =
    record.target.scope === "SAMPLE"
      ? [t("scenarioQuality.sampleTarget"), record.target.itemId]
      : [
          record.target.objectName,
          record.target.labelName ?? "",
          String(record.target.objectId),
        ];
  // 原受控路径可匹配目标标签与标识，统一搜索时保留该能力。
  return [record.content, record.reviewerName, ...targetNames, itemName].some(
    (value) => value.toLocaleLowerCase().includes(search.value),
  );
}
const canLocate = computed(() =>
  Boolean(
    props.locate &&
      selected.value?.target.scope === "OBJECT" &&
      selected.value.objectExists !== false,
  ),
);
// 分组查询的关键词交给接入方，不在当前页做本地过滤。
watch(keyword, () => {
  if (props.reviewEnabled) queueReviewQuery();
});

// 新会话、数据源或保存刷新信号到达时重新查询；卸载时由 Vue 注销监听。
watch(
  [
    () => props.session?.sessionId,
    () => props.dataSource,
    () => props.refreshKey,
  ],
  () => {
    page.value = 1;
    keyword.value = "";
    handleBack();
    void loadHistory();
  },
  { immediate: true },
);

/** 查询与渲染状态归公共 Panel 所有，旧请求不能覆盖新会话或新页。 */
async function loadHistory() {
  const current = ++queryOperation;
  const session = props.session;
  records.value = [];
  loadError.value = false;
  if (!session || !props.dataSource) {
    queryLoading.value = false;
    total.value = 0;
    return;
  }
  queryLoading.value = true;
  try {
    const result = await props.dataSource.list(session, page.value, pageSize);
    if (current !== queryOperation) return;
    records.value = result.records;
    total.value = result.total;
  } catch (error) {
    if (current === queryOperation) {
      total.value = 0;
      loadError.value = true;
      message.error(
        error instanceof Error
          ? error.message
          : t("scenarioIframeLayout.loadFailed"),
      );
    }
  } finally {
    if (current === queryOperation) queryLoading.value = false;
  }
}

/** 旧 items 模式由业务层刷新；受控模式由本面板查询，避免两个所有者重复请求。 */
function handleRefresh() {
  if (!controlled.value) {
    emit("refresh");
    return;
  }
  page.value = 1;
  void loadHistory();
}

/** 旧受控模式切换页码后重新查询；分组模式不展示分页控件。 */
function handlePageChange(value: number) {
  page.value = value;
  void loadHistory();
}

/** 筛选按钮先占位。级别筛选规则未定，点击不查询、不改变列表。 */
function handleReviewFilter() {
  // 后续在这里接入筛选条件。
}

/** 输入停顿或按下回车后按批注内容查询。 */
function handleSearchConfirm() {
  if (!props.reviewEnabled) return;
  window.clearTimeout(reviewKeywordTimer);
  emitReviewQuery(1);
}

/** 关键词停止输入后再查询，避免每个字都打一次分组接口。 */
function queueReviewQuery() {
  window.clearTimeout(reviewKeywordTimer);
  reviewKeywordTimer = window.setTimeout(() => handleSearchConfirm(), 300);
}

/** 把搜索词交给接入方。历史不再按级别筛选。 */
function emitReviewQuery(pageNo: number) {
  emit("review-query", {
    keyword: keyword.value.trim(),
    pageNo,
  });
}

/**
 * 已删除目标只提示，不改变画布选中。
 * 正在审核的对象会打开属性面板，历史对象只定位。样本批注打开弹窗。
 */
function handleReviewSelect(
  row: QualityReviewRow,
  source: "current" | "history",
) {
  if (row.deleted) {
    message.warning(t("scenarioQuality.annotationMissing"));
    return;
  }
  if (row.scope === "SAMPLE") {
    // 正在审核的样本行把已展示的正文交给弹窗，避免弹窗再查失败时打开空白表单。
    if (source === "current" && canOpenSampleComment.value)
      emit("sample-comment", currentSampleDraft(row));
    return;
  }
  emit("review-select", { row, openProperty: source === "current" });
}

/** 删除正在审核的问题由接入方调用接口，公共面板不直接改列表。 */
function handleReviewDelete(row: QualityReviewRow) {
  if (
    !permissions.value.review ||
    !props.reviewCurrent?.editable ||
    !props.reviewCurrent.issues.some((issue) => issue.id === row.id)
  )
    return;
  emit("review-delete", row);
}

/** 退出详情使未完成定位结果失效，不能回写下一条详情。 */
function handleBack() {
  selected.value = undefined;
  locating.value = false;
  locateOperation += 1;
}

/** 将宿主定位结果转换为一次性消息，避免在详情区追加状态条。 */
function notifyLocate(status: QualityActionResult["status"]) {
  const content = t(`scenarioQuality.locate.${status}`);
  if (status === "success") message.success(content);
  else if (status === "failed") message.error(content);
  else message.warning(content);
}

/** 公共层只管理定位请求状态，真正切帧/选择由宿主回调完成。 */
async function handleLocate() {
  if (!canLocate.value || !selected.value || !props.locate || locating.value)
    return;
  const current = ++locateOperation;
  locating.value = true;
  try {
    const result = await props.locate(selected.value);
    if (
      current === locateOperation &&
      result.sessionId === props.session?.sessionId
    )
      notifyLocate(result.status);
  } catch {
    // 通信失败必须显示失败状态，不把目标缺失与通信异常混为成功。
    if (current === locateOperation) notifyLocate("failed");
  } finally {
    if (current === locateOperation) locating.value = false;
  }
}

// 销毁后使查询/定位回执同时失效，避免异步结果更新已关闭面板。
onBeforeUnmount(() => {
  queryOperation += 1;
  locateOperation += 1;
  window.clearTimeout(reviewKeywordTimer);
});

/** 样本批注入口只在质检模式展示；iframe 内不渲染弹窗，点击仅通知宿主。 */
const canOpenSampleComment = computed(
  () =>
    permissions.value.review &&
    canComment.value &&
    props.reviewCurrent?.editable !== false,
);
const sampleCommentVisible = computed(
  () => props.showSampleComment && canOpenSampleComment.value,
);

/** 请求宿主关闭当前质检历史 iframe。 */
function handleClose() {
  emit("close");
}

/** 保留筛选通知契约；列表已按本地关键词即时过滤。 */
function handleFilter() {
  emit("filter", keyword.value.trim());
}

/** 历史点击行为交给工作台决定，公共布局不直接定位场景标注。 */
function handleSelect(record: QualityHistoryRecord) {
  if (controlled.value) {
    const found = records.value.find((item) => item.qcId === record.qcId);
    if (!found) return;
    handleBack();
    selected.value = JSON.parse(JSON.stringify(found)) as QualitySessionRecord;
    return;
  }
  emit("select", record);
}

/**
 * 标题栏和正在审核样本行共用的回填草稿。
 * 正文始终传递，编辑权限单独交给弹窗控制。
 */
function currentSampleDraft(row?: QualityReviewRow) {
  if (!props.reviewCurrent) return undefined;
  const sample =
    row?.scope === "SAMPLE"
      ? row
      : props.reviewCurrent.issues.find((item) => item.scope === "SAMPLE");
  if (!sample) return undefined;
  return {
    id: sample.id,
    editable: props.reviewCurrent.editable,
    description: sample.description,
    issueLevel: sample.severity,
  };
}

/** 请求宿主打开样本批注弹窗，并把正在审核里已有的样本问题一并带上。 */
function handleSampleComment() {
  if (!sampleCommentVisible.value) return;
  emit("sample-comment", currentSampleDraft());
}
</script>

<style scoped lang="less">
.qc-history-layout {
  display: block;
  width: 100%;
  height: 100%;
  min-width: 0;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
}

.qch-panel-loading {
  width: 100%;
  height: 100%;
}

/* 普通面板自带完整边界；嵌入式 compact 仍由宿主提供外壳。 */
.qc-history-layout:not(.qch-compact) {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px 0 0 8px;
}

.qch-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  height: 100%;
  flex-direction: column;
  overflow: hidden;
  background: var(--dm-bg-container);
}

.qch-header {
  display: flex;
  /* 与标注对象标题栏使用相同总高度，保持宿主工具栏入口对齐。 */
  box-sizing: border-box;
  flex: 0 0 auto;
  align-items: center;
  padding: 12px 4px 12px 12px;
  border-bottom: 1px solid var(--dm-border-2);
}

.qch-title {
  margin: 0;
  color: var(--dm-text);
}

.qch-header-actions {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 8px;
  margin-left: 8px;
}

/* 标题旁使用紧凑描边图标，保留完整样本批注提示和可访问名称。 */
.qch-sample-button {
  display: inline-flex;
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 4px;
  color: var(--sip-review-sample-icon, var(--dm-text-2));
  background: var(--dm-bg-elevated);
}

.qch-icon-button {
  color: var(--dm-text-2);
}

.qch-icon-button {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  padding: 0;
  line-height: 1;
}

.qch-toolbar {
  display: flex;
  flex: 0 0 auto;
  padding: 8px 12px;
  border-bottom: 1px solid var(--dm-border-2);
}

/* 搜索框吃掉剩余宽度，筛选按钮靠右，其右边框距工具栏右边 12px。 */
.qch-search {
  width: auto;
  height: 32px;
  flex: 1 1 auto;
  min-width: 0;
  border-radius: 3px;
}

/* 仅统一搜索前缀与筛选图标的颜色，保留输入文字和占位符的主题层级。 */
.qch-search :deep(.ant-input-prefix) {
  color: var(--dm-text-2);
}

.qch-filter-button {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  padding: 0;
  font-size: 0.16rem;
  border-radius: 3px;
  color: var(--dm-text-2);
}

.qch-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

/* 窄面板只预留细滚动条，避免系统默认宽度挤压批注正文与标签。 */
.qch-content::-webkit-scrollbar {
  width: 4px;
  height: 4px;
}

.qch-content::-webkit-scrollbar-thumb {
  border-radius: 2px;
  background: var(--dm-text-3);
}

.qch-content::-webkit-scrollbar-track {
  background: transparent;
}

.qch-compact {
  display: flex;
  min-width: 0;
}
.qch-compact .qch-panel {
  flex: 1;
  border-right: 0;
}
.qch-compact .qch-search {
  width: auto;
  flex: 1;
  min-width: 0;
}
.qch-detail-actions {
  display: flex;
  padding: 12px;
}
.qch-detail {
  flex: 1;
  min-height: 0;
  height: auto;
}
.qch-pagination {
  padding: 12px;
}
</style>
