<template>
  <section
    class="qc-history-layout"
    :class="{
      'qch-compact': compact,
      'qch-without-rail': !railEnabled,
    }"
  >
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
            type="primary"
            class="qch-sample-button"
            :title="$t('scenarioIframeLayout.sampleComment')"
            @click="handleSampleComment"
          >
            {{ $t("scenarioIframeLayout.sampleComment") }}
          </a-button>
          <a-button
            type="text"
            class="qch-icon-button"
            :title="$t('scenarioIframeLayout.close')"
            :aria-label="$t('scenarioIframeLayout.close')"
            @click="handleClose"
          >
            <CloseOutlined />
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
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
          <a-button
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
          <a-spin v-if="queryLoading" class="qch-loading" />
          <div
            v-else-if="loadError"
            class="qch-load-failed"
            aria-hidden="true"
          />
          <ScenarioQcHistory
            v-else
            :items="displayItems"
            :group-by-review="props.groupByReview"
            @select="handleSelect"
          />
        </div>
        <a-pagination
          v-if="controlled && total > 0"
          class="qch-pagination"
          :current="page"
          :page-size="pageSize"
          :total="total"
          :show-size-changer="false"
          @change="handlePageChange"
        />
      </template>
    </main>

    <aside
      v-if="!compact && railEnabled"
      v-show="!props.loading"
      class="qch-rail"
    >
      <a-button
        type="text"
        class="qch-rail-button"
        :title="$t('scenarioIframeLayout.annotationObjects')"
        :aria-label="$t('scenarioIframeLayout.annotationObjects')"
        @click="handleLabelOpen"
      >
        <ScenarioRailIcon type="objects" />
      </a-button>
      <a-button
        type="text"
        class="qch-rail-button qch-rail-button--active"
        :title="$t(props.titleKey)"
        :aria-label="$t(props.titleKey)"
        @click="handleRefresh"
      >
        <ScenarioRailIcon type="quality" />
      </a-button>
    </aside>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  CloseOutlined,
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
import { formatDateTime } from "@/utils/format";
import type {
  QualityActionResult,
  QualityDataSource,
  QualitySession,
  QualitySessionRecord,
} from "./qualitySession";
import ScenarioRailIcon from "./ScenarioRailIcon.vue";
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
    /** 是否由公共面板渲染右侧工具栏；默认开启以兼容现有宿主。 */
    railEnabled?: boolean;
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
    railEnabled: true,
    locate: undefined,
  },
);

const emit = defineEmits<{
  (event: "close"): void;
  (event: "label-open"): void;
  (event: "refresh"): void;
  (event: "filter", keyword: string): void;
  (event: "select", record: QualityHistoryRecord): void;
  (event: "sample-comment"): void;
}>();

const ScenarioQcHistory = SCENARIO_TEMPLATE_COMPONENTS["qc-history"];
const route = useRoute();
const keyword = ref("");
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
  if (!controlled.value) return props.items;
  const search = keyword.value.trim().toLocaleLowerCase();
  return records.value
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
    }))
    .filter(
      (item) =>
        !search ||
        `${item.targetDisplay} ${item.record.content} ${item.record.reviewerName}`
          .toLocaleLowerCase()
          .includes(search),
    );
});
const canLocate = computed(() =>
  Boolean(
    props.locate &&
      selected.value?.target.scope === "OBJECT" &&
      selected.value.objectExists !== false,
  ),
);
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

/** 分页总数由数据源提供，不能使用当前过滤后的意见数替代。 */
function handlePageChange(value: number) {
  page.value = value;
  void loadHistory();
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
});

/** 样本批注入口只在质检模式展示；iframe 内不渲染弹窗，点击仅通知宿主。 */
const sampleCommentVisible = computed(
  () => props.showSampleComment && route.query.mode === "quality",
);

/** 请求宿主关闭当前质检历史 iframe。 */
function handleClose() {
  emit("close");
}

/** 请求宿主切回标注对象面板，历史列表状态由当前 iframe 保持。 */
function handleLabelOpen() {
  emit("label-open");
}

/** 将历史搜索词交给业务布局，公共外壳不直接过滤模板数据。 */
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

/** 请求宿主打开样本批注弹窗，当前 iframe 不持有弹窗表单状态。 */
function handleSampleComment() {
  emit("sample-comment");
}
</script>

<style scoped lang="less">
.qc-history-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 48px;
  width: 100%;
  height: 100%;
  min-width: 358px;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
}

.qch-panel-loading {
  grid-column: 1 / -1;
}

/* 新宿主可显式接管 rail；默认值保留原有 iframe 内工具栏。 */
.qch-without-rail {
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
}

.qch-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-right: 1px solid var(--dm-border-2);
}

.qch-header {
  display: flex;
  flex: 0 0 72px;
  align-items: center;
  padding: 0 16px;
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

/* UI 稿使用主题蓝实心按钮，突出样本级批注入口并保持深浅主题一致。 */
.qch-sample-button {
  height: 36px;
  padding: 0 12px;
}

.qch-icon-button,
.qch-rail-button {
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
  font-size: 0.2rem;
  line-height: 1;
}

.qch-toolbar {
  display: flex;
  flex: 0 0 auto;
  padding: 12px;
  border-bottom: 1px solid var(--dm-border-2);
}

.qch-search {
  width: 242px;
  height: 36px;
  flex: 0 0 242px;
}

.qch-filter-button {
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  padding: 0;
  font-size: 0.16rem;
}

.qch-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.qch-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  padding-top: 0;
  background: var(--dm-bg-layout);
}

.qch-rail-button {
  display: inline-flex;
  width: 48px;
  align-items: center;
  justify-content: center;
  padding: 0;
  font-size: 0.22rem;
}

/* 两个入口分别对齐左侧标题栏与搜索工具栏，图标由按钮自身保持垂直居中。 */
.qch-rail-button:first-child {
  height: 72px;
  flex: 0 0 72px;
}

.qch-rail-button:nth-child(2) {
  height: 60px;
  flex: 0 0 60px;
}

.qch-rail-button svg {
  display: block;
  width: 22px;
  height: 22px;
}

.qch-rail-button--active {
  color: var(--dm-primary);
  background: var(--dm-bg-container);
}

.qch-rail-button--active:hover,
.qch-rail-button--active:focus {
  color: var(--dm-primary);
  background: var(--dm-bg-container);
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
.qch-loading {
  display: block;
  padding: 32px;
}
</style>
