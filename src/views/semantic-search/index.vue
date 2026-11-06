<script setup lang="ts">
import { TABLE_PAGE_SIZE, TABLE_PAGE_SIZE_OPTIONS } from "@/constants/table";
import { useI18n } from "vue-i18n";
import { computed, onMounted, reactive, ref, shallowRef } from "vue";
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
import { useUserStore } from "@/stores/user";
import { formatDateTime } from "@/utils/format";
import { useSearchText } from "./useText";
import { useRecommendations } from "./useRecommendations";
import SearchImageGrid from "./components/SearchImageGrid.vue";
import SearchImageDetail from "./components/SearchImageDetail.vue";
const { tr } = useSearchText();
const router = useRouter();
const store = useSemanticSearchStore();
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
const selected = ref<string[]>([]);
const page = ref(1);
const pageSize = ref(TABLE_PAGE_SIZE);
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
const ids = computed(() => snapshot.value?.hits.map((h) => h.sampleId) ?? []);
const pageIds = computed(() =>
  ids.value.slice(
    (page.value - 1) * pageSize.value,
    page.value * pageSize.value,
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
    snapshot.value?.hits.map((h) => [h.sampleId, h.score]) ?? [],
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
  page.value = current;
  pageSize.value = size;
}
let request = 0;
/** 首次使用平台同源场景与数据集，失败可重新加载。 */
async function load() {
  try {
    await store.refresh();
    loadError.value = false;
    query.threshold = store.state?.settings.threshold ?? 0.6;
    query.sceneId = store.scenes[0]?.id ?? 1;
    handleScene();
  } catch {
    loadError.value = true;
  }
}
/** 场景切换只列出其关联的可检索数据集，不把其他场景选项带入查询。 */
function handleScene() {
  query.datasetIds = store.datasets
    .filter((d) => d.sceneIds.includes(query.sceneId) && d.vectorIds.length)
    .map((d) => d.id);
}
/** 每次查询建立新快照并清空旧选择，较早返回的响应不能覆盖最新查询。 */
async function handleSearch() {
  const current = ++request;
  busy.value = true;
  snapshot.value = undefined;
  selected.value = [];
  page.value = 1;
  detailId.value = undefined;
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
  selected.value = selected.value.includes(id)
    ? selected.value.filter((i) => i !== id)
    : [...selected.value, id];
}
/** 当前页按钮只切换本页，保留其他页已选图片。 */
function handleSelectPage(): void {
  if (allPageSelected.value) {
    selected.value = selected.value.filter((id) => !pageIds.value.includes(id));
  } else {
    selected.value = [...new Set([...selected.value, ...pageIds.value])];
  }
}
/** 全选覆盖当前快照所有页，数量只在已选摘要展示。 */
function handleSelectAll(): void {
  selected.value = [...ids.value];
}
/** 一键清空跨页选择。 */
function handleClearSelection(): void {
  selected.value = [];
}
/** 保存完成再清空选择，失败保留配置与勾选。 */
async function handleAdd(single?: string) {
  if (!snapshot.value || saving.value) return;
  const items = single ? [single] : selected.value;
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
/** 回看恢复当时条件、结果与模型版本，不沿用临时勾选。 */
function restoreHistory(item: SearchSnapshot) {
  Object.assign(query, structuredClone(item.query));
  snapshot.value = structuredClone(item);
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
            <div class="ssp-selection items-center gap-8">
              <span>{{ tr("selected", { count: selected.length }) }}</span>

              <a-tooltip :title="tr('selectPage')"
                ><a-button
                  class="ssp-icon-button"
                  :aria-label="tr('selectPage')"
                  :aria-pressed="allPageSelected"
                  :type="allPageSelected ? 'primary' : 'default'"
                  :disabled="!pageIds.length || busy"
                  @click="handleSelectPage"
                  ><template #icon><CheckSquareOutlined /></template></a-button
              ></a-tooltip>
              <a-tooltip :title="tr('selectAllResults')"
                ><a-button
                  class="ssp-icon-button"
                  :aria-label="tr('selectAllResults')"
                  :disabled="!ids.length || busy"
                  @click="handleSelectAll"
                  ><template #icon><SelectOutlined /></template></a-button
              ></a-tooltip>
              <a-tooltip v-if="selected.length" :title="tr('clearSelection')"
                ><a-button
                  class="ssp-icon-button"
                  :aria-label="tr('clearSelection')"
                  @click="handleClearSelection"
                  ><template #icon><ClearOutlined /></template></a-button
              ></a-tooltip>
              <a-tooltip :title="tr('add')"
                ><a-button
                  class="ssp-icon-button"
                  type="primary"
                  :aria-label="tr('add')"
                  :disabled="!selected.length"
                  :loading="saving"
                  @click="handleAdd()"
                  ><template #icon><PlusOutlined /></template></a-button
              ></a-tooltip>
            </div>
            <a-popover
              trigger="click"
              placement="bottomRight"
              :title="tr('searchOptions')"
            >
              <template #content
                ><div class="ssp-options flex-column gap-16">
                  <label class="ssp-field ssp-field--threshold"
                    ><a-tooltip :title="tr('thresholdTip')"
                      ><span class="font-sm">{{
                        tr("threshold")
                      }}</span></a-tooltip
                    ><a-input-number
                      v-model:value="query.threshold"
                      :min="0"
                      :max="1"
                      :step="0.05"
                      :precision="2"
                  /></label>
                  <div class="ssp-field ssp-field--switch">
                    <span class="font-sm">{{ tr("suppress") }}</span
                    ><a-switch v-model:checked="query.suppress" />
                  </div></div
              ></template>
              <a-button
                class="ssp-icon-button"
                :aria-label="tr('searchOptions')"
                :title="tr('searchOptions')"
                ><template #icon><SettingOutlined /></template
              ></a-button>
            </a-popover>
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
          <a-tooltip :title="tr('search')"
            ><a-button
              class="ssp-icon-button"
              :aria-label="tr('search')"
              :loading="busy"
              @click="handleSearch"
              ><template #icon><EnterOutlined /></template></a-button
          ></a-tooltip>
        </div>
        <div class="ssp-examples items-center flex-wrap gap-8 m-t-12">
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
      </a-card>
      <a-card :bordered="false" class="ssp-results flex-1">
        <a-skeleton v-if="busy" active :paragraph="{ rows: 8 }" />
        <template v-else-if="snapshot && ids.length">
          <div class="ssp-gallery flex-1">
            <SearchImageGrid
              :ids="pageIds"
              :selected="selected"
              :candidate-ids="poolIds"
              :scores="scores"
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
          :description="tr('noResults')"
        />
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
          {{ formatDateTime(item.createdAt) }} · {{ tr("threshold") }}
          {{ item.query.threshold }} · {{ item.hits.length }}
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
.ssp-query :deep(.ant-card-body),
.ssp-results :deep(.ant-card-body) {
  padding: 20px;
}
.ssp-search .ant-input-affix-wrapper {
  flex: 1;
}
/* 搜索行沿用平台主色，回车按钮保留原生尺寸。 */
/* 检索输入独占下一行，标题栏筛选保持原有控件宽度。 */
.ssp-search {
  min-width: 0;
  border-bottom: 3px solid var(--dm-primary);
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
.ssp-options {
  min-width: 220px;
}
.ssp-options .ssp-field {
  width: 100%;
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
.ssp-field--threshold {
  width: 125px;
}
.ssp-field--switch {
  width: 140px;
  align-items: flex-start;
  padding-bottom: 5px;
}
.ssp-field :deep(.ant-input-number) {
  width: 100%;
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
</style>
