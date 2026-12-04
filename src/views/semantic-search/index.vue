<script setup lang="ts">
import { TABLE_PAGE_SIZE_OPTIONS } from "@/constants/table";
import { useI18n } from "vue-i18n";
import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { useRouter } from "vue-router";
import { message, Modal } from "ant-design-vue";
import {
  SearchOutlined,
  HistoryOutlined,
  InboxOutlined,
  EnterOutlined,
  SettingOutlined,
  CheckSquareOutlined,
  SelectOutlined,
  PlusOutlined,
  ClearOutlined,
  ReloadOutlined,
  FilterOutlined,
  PauseOutlined,
  CaretRightOutlined,
} from "@ant-design/icons-vue";
import {
  addCandidates,
  deleteSearchHistory,
  getSearchHistory,
  runSearch,
  type SearchQuery,
  type SearchSnapshot,
} from "@/api/semantic-search";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import {
  getRerankAnnotationSettings,
  type RerankAnnotationSettings,
} from "@/api/prompt-templates";
import { useUserStore } from "@/stores/user";
import { formatDateTime } from "@/utils/format";
import { useSearchText } from "./useText";
import { useTemporaryAnnotations } from "./useTemporaryAnnotations";
import { useReranking } from "./useReranking";
import { useRerankScan } from "./useRerankScan";
import { useRecommendations } from "./useRecommendations";
import SearchImageGrid from "./components/SearchImageGrid.vue";
import SearchImageDetail from "./components/SearchImageDetail.vue";
import { useSearchSettingsAccess } from "@/views/search-settings/useSearchSettingsAccess";
const { tr } = useSearchText();
const router = useRouter();
const store = useSemanticSearchStore();
const { admin: canConfigureSearch } = useSearchSettingsAccess();
const user = useUserStore();
const userId = computed(() => String(user.user?.id ?? ""));
const query = reactive<SearchQuery>({
  sceneId: 1,
  datasetIds: [],
  text: "",
  threshold: 0.6,
  suppress: false,
  candidate: "all",
});
const snapshot = shallowRef<SearchSnapshot>();
const rerankAnnotation = shallowRef<RerankAnnotationSettings>({
  enabled: false,
});
const selected = ref<string[]>([]);
const page = ref(1);
const pageSize = ref(50);
const detailId = ref<string>();
const busy = ref(false);
const saving = ref(false);
const historyOpen = ref(false);
const histories = shallowRef<SearchSnapshot[]>([]);
const loadError = ref(false);
const {
  phrases: recommendations,
  loading: recommendationLoading,
  error: recommendationError,
  available: recommendationAvailable,
  generation: generationSettings,
  refresh: refreshRecommendations,
} = useRecommendations(() => ({
  userId: userId.value,
  query,
  sceneName:
    store.scenes.find((scene) => scene.id === query.sceneId)?.name ?? "",
  datasets: store.datasets,
  settings: store.state?.settings,
}));
const sceneOptions = computed(() =>
  store.scenes.map((s) => ({ value: s.id, label: s.name })),
);
const datasetOptions = computed(() =>
  store.datasets
    .filter((d) => d.sceneIds.includes(query.sceneId))
    .map((d) => ({
      value: d.id,
      label: `${d.name} · ${d.vectorIds.length}/${d.sampleIds.length}`,
      disabled: !d.vectorIds.length,
    })),
);
const reranking = useReranking(snapshot, selected);
const {
  task: rerankTask,
  locked: rerankLocked,
  error: rerankError,
  progress: rerankProgress,
  accepted: acceptedIds,
} = reranking;
const temporaryAnnotations = useTemporaryAnnotations(() => ({
  userId: userId.value,
  sceneId: snapshot.value?.query.sceneId,
  searchId: snapshot.value?.id,
  taskId: rerankTask.value?.id,
  annotationPromptVersion: rerankTask.value?.annotationPromptVersion,
  annotationEnabled: rerankAnnotation.value.enabled,
  ids: acceptedIds.value,
  config: store.state?.settings.multimodal,
}));
/** 详情仅接收本页面内存中的结果，始终不并入检索快照或候选数据。 */
const detailAnnotation = computed(() =>
  detailId.value
    ? temporaryAnnotations.states.value[detailId.value]
    : undefined,
);
const annotationEnabled = temporaryAnnotations.enabled;
const showAnnotations = computed(
  () => !!rerankTask.value && annotationEnabled.value,
);
/** 当前图片失败时允许手动重试，成功结果继续复用。 */
function handleRetryAnnotation() {
  if (detailId.value) temporaryAnnotations.retry(detailId.value);
}
const ids = reranking.ids;
const rerankEnabled = computed(
  () => store.state?.settings.reranker?.enabled === true,
);
const vectorEnabled = computed(
  () => store.state?.settings.vectorEnabled !== false,
);
const rerankStateText = computed(() => {
  const status = rerankTask.value?.status;
  // 处理中只展示进度与计数，暂停、完成和异常仍保留状态提示。
  if (!status || status === "queued" || status === "running") return "";
  return tr(
    status === "paused"
      ? "rerankPaused"
      : status === "pausing"
        ? "rerankPausing"
        : status === "done"
          ? "rerankDone"
          : status === "partial"
            ? "rerankPartial"
            : status === "failed"
              ? "rerankFailed"
              : "rerankRunning",
  );
});
const rerankSummary = computed(() => {
  const task = rerankTask.value;
  return task
    ? tr("rerankProgress", {
        completed: task.completed,
        total: task.total,
        kept: acceptedIds.value.length,
        removed: task.results.length - acceptedIds.value.length,
        failed: task.failures.length,
      })
    : "";
});
// 统计沿用真实结果，仅压缩展示方式，完整描述仍提供给进度条辅助阅读。
const rerankCounts = computed(() =>
  tr("rerankCounts", {
    kept: acceptedIds.value.length,
    removed: (rerankTask.value?.results.length ?? 0) - acceptedIds.value.length,
    failed: rerankTask.value?.failures.length ?? 0,
  }),
);
// 等待遮罩按任务成员计算，不以勾选或可见页推断处理状态。
const pendingRerankIds = computed(() => {
  const task = rerankTask.value;
  if (!task) return [];
  const completed = new Set(
    [...task.results, ...task.failures].map((item) => item.sampleId),
  );
  return task.sampleIds.filter((id) => !completed.has(id));
});
const rerankProgressStyle = computed(() => ({
  width: `${rerankProgress.value}%`,
}));
const canAddSelection = computed(
  () =>
    selected.value.length > 0 &&
    !rerankLocked.value &&
    (!rerankTask.value ||
      selected.value.every((id) => acceptedIds.value.includes(id))),
);
/** 已有任务恢复或重试，不重复创建本次成功分数。 */
async function handleRerank(): Promise<void> {
  detailId.value = undefined;
  page.value = 1;
  if (rerankTask.value?.status === "paused") await reranking.resume();
  else if (rerankTask.value?.status === "failed") await reranking.resume(true);
  else if (!rerankTask.value)
    await reranking.start(
      store.state?.settings.reranker?.threshold ?? 0.5,
      store.state?.settings.rerankLimit ?? 50,
      store.state?.settings.multimodal?.enabled
        ? rerankAnnotation.value
        : undefined,
    );
}
/** 清除本次结果的门槛，保留系统默认值和已评分结果。 */
async function handleClearRerankThreshold(): Promise<void> {
  if (rerankLocked.value) return;
  await reranking.threshold(null);
  page.value = 1;
}
/** 完成后一次提示失去的勾选，避免每张图片弹一次消息。 */
let selectionBeforeRerank = 0;
watch(rerankLocked, (locked, previous) => {
  if (locked && !previous) selectionBeforeRerank = selected.value.length;
  if (!locked && previous) {
    const removed = selectionBeforeRerank - selected.value.length;
    if (removed > 0)
      message.info(tr("rerankSelectionRemoved", { count: removed }));
  }
});
watch(
  () => rerankTask.value?.status,
  (status) => {
    if (status === "done" || status === "partial") page.value = 1;
  },
);
const pageIds = computed(() =>
  ids.value.slice(
    (page.value - 1) * pageSize.value,
    page.value * pageSize.value,
  ),
);
const { displayIds: scanDisplayIds, scanningIds } = useRerankScan(
  pageIds,
  computed(() => rerankTask.value?.activeSampleId),
  computed(
    () =>
      `${snapshot.value?.id}:${rerankTask.value?.id}:${page.value}:${pageSize.value}`,
  ),
);
/** 空结果不显示已全选状态，切页时使用同一快照计算。 */
const allPageSelected = computed(
  () =>
    pageIds.value.length > 0 &&
    pageIds.value.every((id) => selected.value.includes(id)),
);
const poolIds = computed(() => store.candidates.map((c) => c.sampleId));
const scores = computed(() =>
  Object.fromEntries(
    rerankTask.value
      ? Object.entries(reranking.resultScores.value)
      : (snapshot.value?.hits.map((h) => [h.sampleId, h.score]) ?? []),
  ),
);
const candidateOptions = computed(() =>
  ["all", "out", "in"].map((key) => ({ value: key, label: tr(key) })),
);
const { t } = useI18n();
/** 分页文案与列表页共用平台语言包，不覆盖Ant分页样式。 */
function formatTotal(total: number, range: [number, number]) {
  return t("ruleCenter.pagination", { start: range[0], end: range[1], total });
}
/** 每页数量改变后回到首页，临时选择仍按结果快照保留。 */
function handlePage(current: number, size: number) {
  if (rerankLocked.value) return;
  page.value = current;
  pageSize.value = size;
}
let request = 0;
/** 首次使用平台同源场景与数据集，失败可重新加载。 */
async function load() {
  try {
    await store.refresh();
    loadError.value = false;
    applySavedSearchOptions();
    query.sceneId = store.scenes[0]?.id ?? 1;
    handleScene();
  } catch {
    loadError.value = true;
  }
}
/** 新查询使用当前保存值，历史快照保留当时的参数。 */
function applySavedSearchOptions() {
  query.threshold = store.state?.settings.threshold ?? 0.6;
  query.suppress = store.state?.settings.suppress ?? false;
}
/** 场景切换只列出其关联的可检索数据集，不把其他场景选项带入查询。 */
function handleScene() {
  query.datasetIds = store.datasets
    .filter((d) => d.sceneIds.includes(query.sceneId) && d.vectorIds.length)
    .map((d) => d.id);
}
/** 每次查询建立新快照并清空旧选择，较早返回的响应不能覆盖最新查询。 */
async function handleSearch() {
  if (!vectorEnabled.value) {
    message.warning(tr("vectorDisabled"));
    return;
  }
  reranking.reset();
  const current = ++request;
  busy.value = true;
  snapshot.value = undefined;
  selected.value = [];
  page.value = 1;
  detailId.value = undefined;
  applySavedSearchOptions();
  try {
    const next = await runSearch(userId.value, {
      ...query,
      datasetIds: [...query.datasetIds],
    });
    if (current === request) snapshot.value = next;
  } catch (error) {
    if (current === request)
      message.error(error instanceof Error ? error.message : tr("failed"));
  } finally {
    if (current === request) busy.value = false;
  }
}
/** 模型推荐词复用填入并检索流程，不维护第二套结果。 */
function handleExample(text: string) {
  query.text = text;
  void handleSearch();
}
/** 跨页勾选保持独立，仅从当前快照有效成员中加入。 */
function toggle(id: string) {
  if (rerankLocked.value) return;
  selected.value = selected.value.includes(id)
    ? selected.value.filter((i) => i !== id)
    : [...selected.value, id];
}
/** 当前页按钮只切换本页，保留其他页已选图片。 */
function handleSelectPage(): void {
  if (rerankLocked.value) return;
  if (allPageSelected.value) {
    selected.value = selected.value.filter((id) => !pageIds.value.includes(id));
  } else {
    selected.value = [...new Set([...selected.value, ...pageIds.value])];
  }
}
/** 全选覆盖当前快照所有页，数量只在已选摘要展示。 */
function handleSelectAll(): void {
  if (rerankLocked.value) return;
  selected.value = [...ids.value];
}
/** 一键清空跨页选择。 */
function handleClearSelection(): void {
  if (rerankLocked.value) return;
  selected.value = [];
}
/** 保存完成再清空选择，失败保留配置与勾选。 */
async function handleAdd(single?: string) {
  if (!snapshot.value || saving.value || rerankLocked.value) return;
  const items = single ? [single] : selected.value;
  if (rerankTask.value && items.some((id) => !acceptedIds.value.includes(id)))
    return;
  if (!items.length) {
    message.warning(tr("noSelection"));
    return;
  }
  saving.value = true;
  try {
    await addCandidates(userId.value, snapshot.value.id, items);
    await store.refresh();
    selected.value = selected.value.filter((id) => !items.includes(id));
    message.success(tr("added"));
  } catch (error) {
    message.error(error instanceof Error ? error.message : tr("failed"));
  } finally {
    saving.value = false;
  }
}
/** 仅向本人开放历史快照，回看不执行新查询。 */
async function openHistory() {
  try {
    histories.value = await getSearchHistory(userId.value);
    historyOpen.value = true;
  } catch {
    message.error(tr("loadFailed"));
  }
}

/** 检索配置入口始终可见，只有获授权的账号才能进入配置页。 */
function handleOpenSearchSettings() {
  if (!canConfigureSearch.value) {
    message.warning(tr("forbidden"));
    return;
  }
  void router.push({ name: "search-settings" });
}
/** 回看恢复当时条件、结果与模型版本，不沿用临时勾选。 */
function restoreHistory(item: SearchSnapshot) {
  reranking.reset();
  request++;
  busy.value = false;
  Object.assign(query, structuredClone(item.query));
  delete query.limit;
  snapshot.value = structuredClone(item);
  reranking.restore(item.rerank);
  selected.value = [];
  page.value = 1;
  historyOpen.value = false;
}
/** 删除历史不删除候选或生成结果，取消不修改文件。 */
function removeHistory(item: SearchSnapshot) {
  Modal.confirm({
    title: tr("delete") + " " + tr("history"),
    content: item.query.text,
    centered: true,
    onOk: async () => {
      await deleteSearchHistory(userId.value, item.id);
      histories.value = await getSearchHistory(userId.value);
      message.success(tr("historyDeleted"));
    },
  });
}
onMounted(load);
// Load the opt-in separately so template storage never blocks normal search.
watch(
  [userId, () => user.user?.merchantId],
  async ([id], _, onCleanup) => {
    rerankAnnotation.value = { enabled: false };
    if (!id) return;
    let current = true;
    onCleanup(() => {
      current = false;
    });
    try {
      const saved = await getRerankAnnotationSettings();
      if (current) rerankAnnotation.value = saved;
    } catch (cause) {
      console.warn("Failed to read rerank annotation settings", cause);
    }
  },
  { immediate: true },
);
</script>
<template>
  <main class="semantic-search-page flex-column gap-16">
    <a-result v-if="loadError" status="error" :title="tr('loadFailed')"
      ><template #extra
        ><a-button @click="load">{{ tr("retry") }}</a-button></template
      ></a-result
    >
    <template v-else>
      <a-card :bordered="false" class="ssp-query">
        <div
          class="ssp-topbar flex-between items-center flex-wrap gap-16 m-b-20"
        >
          <h1 class="font-xl font-bold m-0">{{ tr("title") }}</h1>
          <div class="ssp-toolbar items-center flex-wrap gap-8">
            <label class="ssp-field ssp-toolbar-field ssp-field--compact"
              ><span class="font-sm">{{ tr("scene") }}</span
              ><a-select
                v-model:value="query.sceneId"
                :options="sceneOptions"
                :placeholder="tr('selectScene')"
                @change="handleScene"
            /></label>
            <label class="ssp-field ssp-toolbar-field ssp-field--compact"
              ><span class="font-sm">{{ tr("candidateState") }}</span
              ><a-select
                v-model:value="query.candidate"
                :options="candidateOptions"
            /></label>
            <label class="ssp-field ssp-field--datasets ssp-toolbar-field"
              ><span class="font-sm">{{ tr("dataset") }}</span
              ><a-select
                v-model:value="query.datasetIds"
                mode="multiple"
                max-tag-count="responsive"
                :options="datasetOptions"
                :placeholder="tr('selectDatasets')"
            /></label>
            <a-tooltip :title="tr('history')"
              ><a-button
                class="ssp-icon-button"
                :aria-label="tr('history')"
                @click="openHistory"
                ><HistoryOutlined /></a-button
            ></a-tooltip>
            <a-tooltip :title="tr('candidates')"
              ><a-button
                class="ssp-icon-button"
                :aria-label="tr('candidates')"
                @click="router.push('/semantic-candidates')"
                ><InboxOutlined /></a-button
            ></a-tooltip>
            <a-tooltip :title="tr('searchConfiguration')">
              <a-button
                class="ssp-icon-button"
                :aria-label="tr('searchConfiguration')"
                @click="handleOpenSearchSettings"
              >
                <template #icon><SettingOutlined /></template>
              </a-button>
            </a-tooltip>
          </div>
        </div>
        <div class="ssp-search items-center gap-12">
          <a-input
            v-model:value="query.text"
            size="large"
            :bordered="false"
            allow-clear
            :placeholder="tr('queryPlaceholder')"
            :aria-label="tr('query')"
            @press-enter="handleSearch"
          />
          <a-tooltip :title="tr(vectorEnabled ? 'search' : 'vectorDisabled')"
            ><a-button
              class="ssp-icon-button"
              :aria-label="tr('search')"
              :loading="busy"
              :disabled="!vectorEnabled"
              @click="handleSearch"
              ><template #icon><EnterOutlined /></template></a-button
          ></a-tooltip>
        </div>
        <div
          v-if="!rerankTask"
          class="ssp-examples items-center flex-wrap gap-8 m-t-12"
        >
          <span class="font-sm ssp-muted">{{ tr("recommendations") }}</span>
          <span
            v-if="recommendationLoading"
            role="status"
            class="font-sm ssp-muted"
          >
            {{ tr("recommendationsLoading") }}
          </span>
          <span
            v-else-if="recommendationError"
            role="alert"
            class="font-sm ssp-muted"
          >
            {{ recommendationError }}
          </span>
          <span
            v-else-if="!generationSettings.enabled"
            role="status"
            class="font-sm ssp-muted"
          >
            {{ tr("recommendationsDisabled") }}
          </span>
          <span
            v-else-if="!recommendations.length"
            role="status"
            class="font-sm ssp-muted"
          >
            {{ tr("recommendationsEmpty") }}
          </span>
          <a-button
            v-for="phrase in recommendations"
            :key="phrase"
            type="link"
            size="small"
            @click="handleExample(phrase)"
            >{{ phrase }}</a-button
          >
          <a-tooltip :title="tr('recommendationsRefresh')">
            <a-button
              type="text"
              class="ssp-icon-button"
              :aria-label="tr('recommendationsRefresh')"
              :loading="recommendationLoading"
              :disabled="!recommendationAvailable"
              @click="refreshRecommendations"
              ><template #icon><ReloadOutlined /></template
            ></a-button>
          </a-tooltip>
        </div>
        <div v-if="rerankTask" class="ssp-rerank-status m-t-12">
          <p v-if="rerankTask.workflowVersionId">
            {{
              tr("rerankWorkflowRun", {
                workflow: rerankTask.workflowId ?? "WF-1002",
                version: rerankTask.workflowVersionId,
                model: rerankTask.model,
                revision: rerankTask.revision,
                input: tr(
                  rerankTask.inputType === "text"
                    ? "rerankTextInput"
                    : "rerankImageInput",
                ),
                sent: rerankTask.sent ?? 0,
                skipped: rerankTask.skipped?.length ?? 0,
              })
            }}
          </p>
          <details v-if="rerankTask.skipped?.length">
            <summary>{{ tr("rerankSkippedDetails") }}</summary>
            <div v-for="item in rerankTask.skipped" :key="item.sampleId">
              {{ item.sampleId }} · {{ item.reason }}
            </div>
          </details>
          <div class="ssp-segmented-progress-row items-center gap-12">
            <div
              class="ssp-segmented-progress"
              role="progressbar"
              :aria-label="rerankSummary"
              :aria-valuenow="rerankProgress"
              :aria-valuetext="rerankSummary"
              :aria-valuemin="0"
              :aria-valuemax="100"
            >
              <div
                class="ssp-segmented-progress-fill"
                :style="rerankProgressStyle"
              />
            </div>
            <span class="ssp-progress-percent font-base"
              >{{ rerankProgress }}%</span
            >
            <div
              role="status"
              class="ssp-progress-summary items-center gap-8 font-sm"
            >
              <span v-if="rerankStateText">{{ rerankStateText }}</span>
              <span class="ssp-muted">{{
                tr("rerankProcessed", {
                  completed: rerankTask.completed,
                  total: rerankTask.total,
                })
              }}</span>
              <span>{{ rerankCounts }}</span>
              <span class="ssp-muted">{{ tr("rerankCountLabels") }}</span>
            </div>
            <div class="ssp-progress-actions items-center gap-8">
              <a-button
                v-if="rerankLocked"
                type="link"
                size="small"
                :disabled="
                  rerankTask.status === 'pausing' || reranking.controlling.value
                "
                @click="reranking.pause"
                ><PauseOutlined />{{ tr("rerankPause") }}</a-button
              >
              <a-button
                v-else-if="rerankTask.status === 'paused'"
                type="link"
                size="small"
                @click="reranking.resume()"
                ><CaretRightOutlined />{{ tr("rerankResume") }}</a-button
              >
              <a-button
                v-else-if="
                  rerankTask.failures.length || rerankTask.status === 'failed'
                "
                type="link"
                size="small"
                @click="reranking.resume(true)"
                >{{ tr("rerankRetry") }}</a-button
              >
            </div>
          </div>
        </div>
        <div v-if="rerankError" role="alert" class="font-sm">
          <span>{{ rerankError }}</span
          ><a-button type="link" size="small" @click="handleSearch">{{
            tr("rerankOriginal")
          }}</a-button>
        </div>
      </a-card>
      <a-card :bordered="false" class="ssp-results flex-1">
        <div class="ssp-results-header flex-between items-center gap-16 m-b-12">
          <h2 class="font-base font-bold m-0">
            {{
              snapshot
                ? tr("vectorResultCount", { count: ids.length })
                : tr("results")
            }}
          </h2>
          <div class="ssp-selection items-center gap-8">
            <span>{{ tr("selected", { count: selected.length }) }}</span>

            <a-tooltip :title="tr('selectPage')"
              ><a-button
                class="ssp-icon-button"
                :aria-label="tr('selectPage')"
                :aria-pressed="allPageSelected"
                :type="allPageSelected ? 'primary' : 'default'"
                :disabled="!pageIds.length || busy || rerankLocked"
                @click="handleSelectPage"
                ><template #icon><CheckSquareOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="tr('selectAllResults')"
              ><a-button
                class="ssp-icon-button"
                :aria-label="tr('selectAllResults')"
                :disabled="!ids.length || busy || rerankLocked"
                @click="handleSelectAll"
                ><template #icon><SelectOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="tr('clearSelection')"
              ><a-button
                class="ssp-icon-button"
                :aria-label="tr('clearSelection')"
                :disabled="!selected.length || busy || rerankLocked"
                @click="handleClearSelection"
                ><template #icon><ClearOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip :title="tr('add')"
              ><a-button
                class="ssp-icon-button"
                type="primary"
                :aria-label="tr('add')"
                :disabled="!canAddSelection"
                :loading="saving"
                @click="handleAdd()"
                ><template #icon><PlusOutlined /></template></a-button
            ></a-tooltip>
            <a-tooltip
              :title="rerankEnabled ? tr('rerank') : tr('rerankDisabled')"
            >
              <a-button
                class="ssp-icon-button"
                :aria-label="tr('rerank')"
                :disabled="
                  !rerankEnabled ||
                  !ids.length ||
                  busy ||
                  rerankLocked ||
                  (!!rerankTask &&
                    !['paused', 'failed'].includes(rerankTask.status))
                "
                @click="handleRerank"
                ><template #icon><FilterOutlined /></template
              ></a-button>
            </a-tooltip>
          </div>
        </div>
        <div
          v-if="busy"
          class="ssp-loading flex-1"
          role="status"
          :aria-label="t('components.loading.tip')"
        >
          <a-spin class="ssp-spinner" size="large" />
        </div>
        <template v-else-if="snapshot && (ids.length || scanDisplayIds.length)">
          <div class="ssp-gallery flex-1">
            <SearchImageGrid
              :ids="scanDisplayIds"
              :selected="selected"
              :candidate-ids="poolIds"
              :scores="scores"
              :disabled="rerankLocked || !!scanningIds.length"
              :active-sample-id="rerankTask?.activeSampleId"
              :scanning-ids="scanningIds"
              :pending-ids="pendingRerankIds"
              :addable-ids="rerankTask ? acceptedIds : undefined"
              :animate="!!rerankTask"
              :score-label="rerankTask ? tr('rerankScore') : tr('vectorScore')"
              @select="toggle"
              @open="detailId = $event"
              @add="handleAdd"
            />
          </div>
          <div class="ssp-pagination flex justify-end m-t-20">
            <a-pagination
              v-model:current="page"
              v-model:page-size="pageSize"
              :total="ids.length"
              :disabled="rerankLocked"
              :show-size-changer="true"
              :page-size-options="TABLE_PAGE_SIZE_OPTIONS"
              :show-total="formatTotal"
              @change="handlePage"
            />
          </div>
        </template>
        <a-empty
          v-else-if="snapshot"
          class="ssp-empty"
          :description="rerankTask ? tr('rerankEmpty') : tr('noResults')"
          ><a-button
            v-if="rerankTask && rerankTask.threshold !== null && !rerankLocked"
            @click="handleClearRerankThreshold"
            >{{ tr("rerankClearThreshold") }}</a-button
          ></a-empty
        >
        <div v-else class="ssp-intro">
          <SearchOutlined class="ssp-intro-icon font-xxxl" />
          <h2 class="font-lg">{{ tr("startTitle") }}</h2>
        </div>
      </a-card>
    </template>
    <SearchImageDetail
      :sample-id="detailId"
      :ids="ids"
      :snapshot="snapshot"
      :annotation="detailAnnotation"
      :annotation-enabled="annotationEnabled"
      :show-annotations="showAnnotations"
      :disabled="
        rerankLocked || (!!rerankTask && !acceptedIds.includes(detailId ?? ''))
      "
      @retry-annotation="handleRetryAnnotation"
      @close="detailId = undefined"
      @move="detailId = $event"
      @add="handleAdd"
    />
    <a-drawer
      :open="historyOpen"
      :title="tr('history')"
      :width="600"
      @close="historyOpen = false"
    >
      <a-empty v-if="!histories.length" :description="tr('noHistory')" />
      <article
        v-for="item in histories"
        :key="item.id"
        class="ssp-history pd-16 m-b-12"
      >
        <div class="flex-between gap-12">
          <strong>{{ item.query.text }}</strong>
          <div class="items-center gap-8">
            <a-button type="link" size="small" @click="restoreHistory(item)">{{
              tr("view")
            }}</a-button
            ><a-button
              type="link"
              danger
              size="small"
              @click="removeHistory(item)"
              >{{ tr("delete") }}</a-button
            >
          </div>
        </div>
        <p class="ssp-muted font-sm m-y-8">
          {{ formatDateTime(item.createdAt) }} ·
          {{ item.rerank ? tr("rerank") : tr("rerankLimit") }}
          {{
            item.rerank
              ? item.rerank.completed
              : (item.query.limit ?? item.hits.length)
          }}
          · {{ item.hits.length }}
          {{ tr("samples") }}
        </p>
        <div class="ssp-muted font-xs">
          {{
            item.query.datasetIds
              .map(
                (id) =>
                  store.datasets.find((d) => d.id === id)?.name ??
                  tr("sourceDeleted"),
              )
              .join("、")
          }}
        </div>
      </article>
    </a-drawer>
  </main>
</template>
<style scoped>
.semantic-search-page {
  height: 100%;
  min-height: 0;
}
/* 与列表页相同，固定上下区域，仅图库消耗剩余空间并滚动。 */
.ssp-query,
.ssp-heading,
.ssp-selection,
.ssp-pagination {
  flex-shrink: 0;
}
.ssp-results {
  min-height: 0;
}
.ssp-results :deep(.ant-card-body) {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.ssp-gallery {
  min-height: 0;
  overflow: auto;
}
.ssp-loading {
  min-height: 0;
  display: grid;
  place-items: center;
}
.ssp-loading .ssp-spinner {
  display: flex;
}
.ssp-query :deep(.ant-card-body),
.ssp-results :deep(.ant-card-body) {
  padding: 20px;
}
.ssp-search :deep(.ant-input-affix-wrapper) {
  flex: 1;
  height: 32px;
  align-items: center;
  padding-block: 0;
}
/* 按2倍截图中的16px留白差校正文字；同高外框不代表字形与回车图标视觉对齐。 */
.ssp-search :deep(input.ant-input) {
  height: 100%;
  line-height: 1;
  padding-block: 0;
  transform: translateY(8px);
}
/* 搜索行沿用平台主色，回车按钮保留原生尺寸。 */
/* 检索输入独占下一行，标题栏筛选保持原有控件宽度。 */
.ssp-search {
  min-width: 0;
  border-bottom: 1.5px solid var(--dm-primary);
  padding-bottom: 12px;
}
.ssp-search :deep(.ant-input-affix-wrapper-focused) {
  box-shadow: none;
}
.ssp-search > :deep(.ant-btn) {
  flex-shrink: 0;
}
/* 单独固定图标按钮外框，避免图标作为普通子节点产生不同宽度。 */
.ssp-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 32px;
  width: 32px;
  min-width: 32px;
  height: 32px;
  padding: 0;
}
.ssp-toolbar {
  margin-left: auto;
  justify-content: flex-end;
}
.ssp-toolbar .ssp-toolbar-field {
  width: auto;
  flex-direction: row;
  align-items: center;
  white-space: nowrap;
}
.ssp-toolbar .ssp-field--datasets {
  width: auto;
}
.ssp-field--compact :deep(.ant-select) {
  width: 140px;
}
.ssp-field--datasets :deep(.ant-select) {
  width: 240px;
}
.ssp-muted {
  color: var(--dm-text-3);
}
.ssp-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 180px;
}
.ssp-selection {
  white-space: nowrap;
}
.ssp-intro {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 32px;
}
.ssp-intro-icon {
  color: var(--dm-primary);
  margin-bottom: 12px;
}
.ssp-empty {
  padding: 64px 0;
}
/* Ant分页把菜单挂在选项容器内；向上定位避免扩大页面滚动高度。 */
.ssp-pagination :deep(.ant-pagination-options) {
  position: relative;
}
.ssp-pagination :deep(.ant-select-dropdown) {
  top: auto !important;
  bottom: calc(100% + 4px);
}
.ssp-history {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.ssp-history strong {
  overflow-wrap: anywhere;
}
/* 结果操作固定在标题行右侧，窄屏横滚，不挤压图标或影响图库内滚。 */
.ssp-results-header {
  flex-shrink: 0;
  overflow-x: auto;
}
.ssp-results-header h2,
.ssp-results-header .ssp-selection {
  flex-shrink: 0;
  white-space: nowrap;
}
/* 进度及操作保持同排；仅在无法容纳最小宽度时横滚。 */
.ssp-progress-summary,
.ssp-progress-actions,
.ssp-progress-percent {
  flex-shrink: 0;
  white-space: nowrap;
}
.ssp-progress-actions :deep(.ant-btn) {
  white-space: nowrap;
}
/* 密集细格只按服务端真实完成比例填充，避免进度动画暗示额外完成量。 */
.ssp-segmented-progress-row {
  width: 100%;
  flex-wrap: nowrap;
  overflow-x: auto;
}
.ssp-segmented-progress {
  flex: 1;
  min-width: 100px;
  height: 20px;
  background: repeating-linear-gradient(
    to right,
    var(--dm-border-2) 0 3px,
    transparent 3px 6px
  );
}
.ssp-segmented-progress-fill {
  height: 100%;
  background: repeating-linear-gradient(
    to right,
    color-mix(in srgb, var(--dm-primary) 40%, var(--dm-border-2)) 0 3px,
    transparent 3px 6px
  );
}
.ssp-progress-percent {
  min-width: 44px;
  text-align: right;
  color: var(--dm-primary);
}
</style>
