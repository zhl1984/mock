<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import { getScenarioOptionsApi } from "@/api/scenario";
import SearchHistoryDrawer from "./components/SearchHistoryDrawer.vue";
import SearchResultThumbnail from "./components/SearchResultThumbnail.vue";
import SearchImageDetail from "./components/SearchImageDetail.vue";
import {
  HistoryOutlined,
  InboxOutlined,
  SettingOutlined,
  EnterOutlined,
  ReloadOutlined,
  CheckSquareOutlined,
  SelectOutlined,
  ClearOutlined,
  PlusOutlined,
  FilterOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import {
  getSceneDatasetOptions,
  createSceneSearchApi,
  type SearchHistoryEntry,
  getSceneSuggestions,
  type SceneDatasetOption,
  type SceneQuery,
  type SceneImage,
  type SearchStage,
} from "@/api/scenario-search";

const { t } = useI18n();
/** 将本页短键映射到场景检索语言包。 */
const label = (key: string) => t("scenarioSearch." + key);
const datasets = shallowRef<SceneDatasetOption[]>([]);
const loadingDatasets = ref(false);
let datasetRequest = 0;
const sceneOptions = shallowRef<{ label: string; value: number }[]>([]);
const selectedSceneId = ref<number>();
const loadingScenes = ref(false);
const draft = ref<SceneQuery>({ datasetIds: [], keyword: "", status: "all" });
const submitted = shallowRef<SceneQuery>();
const api = createSceneSearchApi();
const recordId = ref<number>();
const viewingHistory = ref(false);
let historyRequest = 0;
const history = shallowRef<SearchHistoryEntry[]>([]);
const statusOptions = computed(() =>
  ["all", "outside", "inside"].map((value) => ({ value, label: label(value) })),
);
const words = ref<string[]>([]);
const generatingWords = ref(false);
const searchStage = ref<SearchStage>("understand");
const items = shallowRef<SceneImage[]>([]);
const previewIndex = ref<number>();
/** 从被点击的结果进入预览，勾选状态独立保留。 */
function handlePreview(index: number) {
  previewIndex.value = index;
}
const selected = ref(new Set<number>());
const total = ref(0),
  page = ref(1),
  size = ref(50),
  loading = ref(false);
/** 骨架屏仅覆盖约首屏可视区（最多 15 张），避免大分页渲染过多动画节点。 */
const skeletonCount = computed(() => Math.min(size.value, 15));
const sizes = [10, 20, 50, 100];
const scrollArea = ref<HTMLElement>();
const panel = ref<"history">();
const router = useRouter();
const route = useRoute();
/** 在检索模块中进入二级配置页，保留父页查询快照。 */
function handleConfig() {
  void router.push({ name: "scenario-search-config" });
}
/** 在检索模块中进入候选库二级页，保留父页查询快照。 */
function handleLibrary() {
  void router.push({ name: "candidate-library" });
}
/** 当前路由是否停留在场景检索的子页面。 */
const isChildRoute = computed(
  () =>
    route.name === "scenario-search-config" ||
    route.name === "candidate-library",
);
const tools = [
  { key: "current", icon: CheckSquareOutlined },
  { key: "selectAll", icon: SelectOutlined },
  { key: "clear", icon: ClearOutlined },
  { key: "add", icon: PlusOutlined },
  { key: "rank", icon: FilterOutlined },
];
let wordRequest = 0,
  resultRequest = 0;

/** 尚未提交检索且不在查看历史时展示首屏引导提示，避免直接显示空结果。 */
const showInitialGuide = computed(
  () => submitted.value === undefined && !viewingHistory.value,
);
const canRecommend = computed(
  () =>
    selectedSceneId.value !== undefined && draft.value.datasetIds.length > 0,
);
/** 非加载态且没有可展示的推荐词时显示“暂无推荐词”。 */
const showNoWords = computed(
  () => !generatingWords.value && !words.value.length,
);
/** 条件变化从首批推荐开始，手动换批时排除当前词条。 */
async function refreshWords(excludeWords: string[] = []) {
  const request = ++wordRequest;
  words.value = [];
  generatingWords.value = canRecommend.value;
  if (selectedSceneId.value === undefined || !draft.value.datasetIds.length) {
    return;
  }
  try {
    const next = await getSceneSuggestions(
      selectedSceneId.value,
      draft.value,
      excludeWords,
    );
    // 旧请求可能在用户更换数据集后返回。
    if (request === wordRequest) words.value = next;
  } catch (error) {
    if (request === wordRequest) {
      words.value = [];
      message.error(error instanceof Error ? error.message : label("error"));
    }
  } finally {
    // 旧请求不能提前关闭下一批推荐词的生成提示。
    if (request === wordRequest) generatingWords.value = false;
  }
}
/** 点击刷新时先保留屏幕上的词，再进入加载状态。 */
function handleRefreshWords() {
  void refreshWords([...words.value]);
}
// 场景切换时会先清空并重新加载该场景下的可选数据集，待数据集自动全选后再触发推荐词查询。
watch([() => draft.value.datasetIds, () => draft.value.status], () => {
  void refreshWords();
});

/** 翻页复用已提交记录，查看历史时直接读取已保存的结果。 */
async function loadPage(restore = false) {
  const request = ++resultRequest;
  const params = { pageNo: page.value, pageSize: size.value };
  loading.value = true;
  try {
    let result;
    if (viewingHistory.value && recordId.value !== undefined) {
      result = await api.results(recordId.value, params);
      if (request !== resultRequest) return;
      // 仅在打开历史时恢复条件，之后翻页保留用户未提交的编辑。
      if (restore) {
        const sceneChanged = selectedSceneId.value !== result.query.sceneId;
        submitted.value = result.query;
        draft.value = {
          ...result.query,
          datasetIds: [...result.query.datasetIds],
        };
        selectedSceneId.value = result.query.sceneId;
        if (sceneChanged) {
          void loadDatasetOptions(result.query.sceneId, "restore");
        }
      }
    } else if (submitted.value) {
      result = await api.search(submitted.value, params, recordId.value);
    } else return;
    if (request !== resultRequest) return;
    recordId.value = result.recordId;
    items.value = result.items;
    total.value = result.total;
    scrollArea.value?.scrollTo({ top: 0 });
  } catch (error) {
    if (request === resultRequest) {
      items.value = [];
      total.value = 0;
      message.error(error instanceof Error ? error.message : label("error"));
    }
  } finally {
    if (request === resultRequest) loading.value = false;
  }
}

/** 选中推荐词后，按当前筛选条件提交一次新检索。 */
function handleSuggestion(word: string) {
  draft.value.keyword = word;
  handleSearch();
}

/** 新检索清除历史记录 ID，分页参数使用独立的提交快照。 */
function handleSearch() {
  if (!draft.value.datasetIds.length) {
    message.warning(label("choose"));
    return;
  }
  if (!draft.value.keyword.trim()) {
    message.warning(label("query"));
    return;
  }
  if (selectedSceneId.value === undefined) {
    message.warning(label("chooseScene"));
    return;
  }
  submitted.value = {
    ...draft.value,
    sceneId: selectedSceneId.value,
    datasetIds: [...draft.value.datasetIds],
    keyword: draft.value.keyword.trim(),
  };
  recordId.value = undefined;
  viewingHistory.value = false;
  selected.value.clear();
  page.value = 1;
  void loadPage();
}
/** 从历史接口重新读取列表，旧响应不得覆盖删除后的刷新。 */
async function handleOpenHistory() {
  panel.value = "history";
  const request = ++historyRequest;
  try {
    const result = await api.list();
    if (request === historyRequest) history.value = result.entries;
  } catch (error) {
    if (request === historyRequest)
      message.error(error instanceof Error ? error.message : label("error"));
  }
}
/** 使用记录 ID 回放，不创建新的历史记录。 */
function handleHistory(id: number) {
  panel.value = undefined;
  recordId.value = id;
  viewingHistory.value = true;
  selected.value.clear();
  page.value = 1;
  void loadPage(true);
}
/** 删除当前记录时终止在途分页回写，其他记录继续可用。 */
async function handleRemoveHistory(id: number) {
  try {
    await api.remove(id);
    if (recordId.value === id) {
      ++resultRequest;
      loading.value = false;
      recordId.value = undefined;
      submitted.value = undefined;
      selected.value.clear();
      items.value = [];
      total.value = 0;
      page.value = 1;
    }
    await handleOpenHistory();
  } catch (error) {
    message.error(error instanceof Error ? error.message : label("error"));
    throw error;
  }
}
/** 更换页大小时回到第一页，保留勾选。 */
function handlePage(next: number, nextSize: number) {
  if (loading.value || recordId.value === undefined) return;
  page.value = size.value === nextSize ? next : 1;
  size.value = nextSize;
  void loadPage();
}
/** 按稳定的样本标识切换跨页选择。 */
function handleToggle(id: number) {
  if (selected.value.has(id)) selected.value.delete(id);
  else selected.value.add(id);
}
/** 分页范围依据过滤后的总数生成。 */
function showTotal(count: number, range: [number, number]) {
  return t("scenarioSearch.range", {
    start: range[0],
    end: range[1],
    total: count,
  });
}
/** 按当前场景一次拉取全部数据集选项（pageSize=100），并按触发时机同步勾选状态。 */
async function loadDatasetOptions(
  sceneId: number | undefined,
  mode: "initial" | "switch" | "restore",
) {
  const request = ++datasetRequest;
  // 无有效场景 ID 时清空选项；历史回放不清空已恢复的条件。
  if (sceneId === undefined) {
    datasets.value = [];
    loadingDatasets.value = false;
    if (mode !== "restore") draft.value.datasetIds = [];
    return;
  }
  loadingDatasets.value = true;
  try {
    const options = await getSceneDatasetOptions({
      sceneId,
      pageNo: 1,
      pageSize: 100,
    });
    // 忽略旧场景迟到的响应，避免覆盖当前场景选项。
    if (request !== datasetRequest) return;
    datasets.value = options;
    const enabledIds = options
      .filter((item) => !item.disabled)
      .map((item) => item.value);
    if (mode === "initial" || mode === "switch") {
      // 首屏或切换场景后自动选中当前场景下所有可选（SUCCESS）数据集，随后由监听触发推荐词查询。
      draft.value.datasetIds = enabledIds;
    }
  } catch (error) {
    if (request === datasetRequest) {
      datasets.value = [];
      if (mode !== "restore") draft.value.datasetIds = [];
      message.error(error instanceof Error ? error.message : label("error"));
    }
  } finally {
    if (request === datasetRequest) loadingDatasets.value = false;
  }
}

/** 切换场景时先清空旧数据集选择，避免携带旧场景数据集查询推荐词，再加载新场景可选数据集。 */
function handleSceneChange() {
  draft.value.datasetIds = [];
  void loadDatasetOptions(selectedSceneId.value, "switch");
}

/** 独立加载当前商户的场景，保留接口顺序并默认选中首项。 */
async function loadSceneOptions() {
  loadingScenes.value = true;
  try {
    const options = await getScenarioOptionsApi();
    sceneOptions.value = options.map(({ id, sceneName }) => ({
      value: id,
      label: sceneName,
    }));
    selectedSceneId.value = options[0]?.id;
  } catch {
    // 接口失败时保持空列表，错误提示沿用 API 层处理。
    sceneOptions.value = [];
  } finally {
    loadingScenes.value = false;
  }
}

/** 首屏仅加载场景与对应可选数据集，等待用户主动发起检索。 */
onMounted(async () => {
  try {
    await loadSceneOptions();
    if (selectedSceneId.value !== undefined) {
      await loadDatasetOptions(selectedSceneId.value, "initial");
    }
  } catch {
    message.error(label("error"));
  }
});
</script>
<template>
  <router-view v-if="isChildRoute" />
  <div v-else class="scenario-search flex-column gap-16">
    <section class="ss-panel pd-20 flex-column gap-16">
      <div class="flex-between flex-wrap gap-12">
        <h1 class="m-0 font-xl">{{ label("title") }}</h1>
        <div class="flex items-center flex-wrap gap-8">
          <label for="ss-scene">{{ label("scene") }}</label
          ><a-select
            id="ss-scene"
            v-model:value="selectedSceneId"
            class="ss-filter"
            :options="sceneOptions"
            :loading="loadingScenes"
            @change="handleSceneChange"
          />
          <label for="ss-status">{{ label("status") }}</label
          ><a-select
            id="ss-status"
            v-model:value="draft.status"
            class="ss-filter"
            :options="statusOptions"
          />
          <label for="ss-datasets">{{ label("datasets") }}</label
          ><a-select
            id="ss-datasets"
            v-model:value="draft.datasetIds"
            class="ss-datasets"
            mode="multiple"
            allow-clear
            option-filter-prop="label"
            :max-tag-count="1"
            :options="datasets"
            :loading="loadingDatasets"
            :placeholder="label('choose')"
          />
          <a-tooltip :title="label('history')"
            ><a-button
              class="icon-btn"
              :aria-label="label('history')"
              @click="handleOpenHistory"
              ><HistoryOutlined /></a-button
          ></a-tooltip>
          <a-tooltip :title="label('library')"
            ><a-button
              class="icon-btn"
              :aria-label="label('library')"
              @click="handleLibrary"
              ><InboxOutlined /></a-button
          ></a-tooltip>
          <a-tooltip :title="label('config')"
            ><a-button
              class="icon-btn"
              :aria-label="label('config')"
              @click="handleConfig"
              ><SettingOutlined /></a-button
          ></a-tooltip>
        </div>
      </div>
      <form
        class="ss-query flex items-center gap-8 pd-t-4 pd-b-4"
        @submit.prevent="handleSearch"
      >
        <a-input
          v-model:value="draft.keyword"
          allow-clear
          :bordered="false"
          class="flex-1 font-md"
          :placeholder="label('query')"
          :aria-label="label('query')"
        />
        <a-tooltip :title="label('search')"
          ><a-button
            class="icon-btn"
            html-type="submit"
            :loading="loading"
            :aria-label="label('search')"
            style="margin-bottom: 4px"
            ><template #icon><EnterOutlined /></template></a-button
        ></a-tooltip>
      </form>
      <div class="ss-words flex items-center flex-wrap gap-8">
        <span class="font-sm" style="line-height: 20px">{{
          label("words")
        }}</span>
        <span
          v-if="generatingWords"
          role="status"
          class="ss-generating font-sm"
          style="line-height: 20px"
          >{{ label("generating") }}</span
        >
        <span v-if="showNoWords" class="font-sm" style="line-height: 20px">{{
          label("noWords")
        }}</span>
        <a-button
          v-for="word in words"
          :key="word"
          type="link"
          size="small"
          :disabled="loading"
          @click="handleSuggestion(word)"
          >{{ word }}</a-button
        >
        <a-tooltip :title="label('refresh')"
          ><a-button
            class="icon-btn"
            type="text"
            :disabled="generatingWords || !canRecommend"
            :aria-label="label('refresh')"
            @click="handleRefreshWords"
            ><ReloadOutlined /></a-button
        ></a-tooltip>
      </div>
    </section>
    <section class="ss-panel ss-results flex-column flex-1 pd-20 gap-12">
      <div class="flex-between flex-wrap gap-8">
        <strong role="status" :class="{ 'ss-generating': loading }">{{
          loading
            ? label(searchStage)
            : t("scenarioSearch.results", { count: total })
        }}</strong>
        <div class="flex items-center gap-8">
          <span>{{
            t("scenarioSearch.selected", { count: selected.size })
          }}</span>
          <a-tooltip
            v-for="action in tools"
            :key="action.key"
            :title="label(action.key)"
            ><a-button class="icon-btn" :aria-label="label(action.key)" disabled
              ><component :is="action.icon" /></a-button
          ></a-tooltip>
        </div>
      </div>
      <div
        ref="scrollArea"
        class="ss-scroll flex-1"
        :class="{ 'ss-scroll--loading': loading }"
        :aria-busy="loading"
      >
        <div v-if="loading" class="ss-grid gap-16" aria-hidden="true">
          <div v-for="n in skeletonCount" :key="n" class="ss-card">
            <div class="ss-preview ss-shimmer"></div>
            <div class="ss-skeleton-caption items-center pd-x-8">
              <span class="ss-skeleton-line ss-shimmer"></span>
            </div>
          </div>
        </div>
        <div
          v-else-if="showInitialGuide"
          class="full flex-center flex-column gap-16 ss-guide"
        >
          <SearchOutlined class="ss-guide-icon" />
          <p class="m-0 font-lg ss-guide-text">{{ label("initialGuide") }}</p>
        </div>
        <div v-else-if="!items.length" class="full flex-center">
          <a-empty :description="label('empty')" />
        </div>
        <div v-else class="ss-grid gap-16">
          <article
            v-for="(item, index) in items"
            :key="item.id"
            class="ss-card"
            :class="{ 'ss-card--selected': selected.has(item.id) }"
          >
            <div class="ss-preview">
              <SearchResultThumbnail
                :src="item.url"
                :name="item.name"
                @preview="handlePreview(index)"
              />
              <a-checkbox
                class="ss-check"
                :aria-label="item.name"
                :checked="selected.has(item.id)"
                @change="handleToggle(item.id)"
              /><strong class="ss-score font-xs">{{ item.similarity }}%</strong>
            </div>
            <div class="flex items-center pd-12 gap-4">
              <span class="ss-name flex-1" :title="item.name">{{
                item.name
              }}</span
              ><a-tooltip :title="label('add')"
                ><a-button
                  class="icon-btn"
                  type="text"
                  :aria-label="label('add')"
                  aria-disabled="true"
                  ><PlusOutlined /></a-button
              ></a-tooltip>
            </div>
          </article>
        </div>
      </div>
      <div class="ss-footer flex justify-end">
        <a-pagination
          :disabled="loading || recordId === undefined"
          :current="page"
          :page-size="size"
          :total="total"
          :page-size-options="sizes.map(String)"
          show-size-changer
          :show-total="showTotal"
          @change="handlePage"
        />
      </div>
    </section>
    <SearchHistoryDrawer
      :open="panel === 'history'"
      :entries="history"
      :remove="handleRemoveHistory"
      @view="handleHistory"
      @close="panel = undefined"
    />
    <SearchImageDetail
      v-if="previewIndex !== undefined && recordId !== undefined"
      :items="items"
      :initial-index="previewIndex"
      :record-id="recordId"
      :load-detail="api.detail"
      :offset="(page - 1) * size"
      :total="total"
      @close="previewIndex = undefined"
    />
  </div>
</template>
<style scoped>
.icon-btn :deep(.anticon svg) {
  width: 16px;
  height: 16px;
}
.ss-panel {
  background: var(--dm-bg-container);
  border-radius: 8px;
}
.ss-filter {
  width: 140px;
}
.ss-datasets {
  width: 240px;
  max-width: 100%;
}
.ss-query {
  border-bottom: 1px solid var(--dm-primary);
}
.ss-query :deep(input.ant-input) {
  font-size: inherit;
}
.ss-words {
  color: var(--dm-text-3);
}
.ss-generating {
  background: linear-gradient(90deg, #777 30%, #eee 50%, #777 70%) 0 50% / 200%
    100%;
  background-clip: text;
  color: transparent;
  animation: ss-flow 1.4s linear infinite;
}
@keyframes ss-flow {
  to {
    background-position: -200% 50%;
  }
}
.ss-shimmer {
  background: linear-gradient(
      90deg,
      var(--dm-fill-2) 25%,
      var(--dm-fill-4) 50%,
      var(--dm-fill-2) 75%
    )
    0 50% / 200% 100%;
  animation: ss-flow 1.4s linear infinite;
}
.ss-skeleton-caption {
  /* 与结果卡片标题行一致：上下 12px 内边距 + 32px 加入候选按钮。 */
  height: 56px;
}
.ss-skeleton-line {
  width: 72%;
  height: 12px;
  border-radius: 4px;
}
@media (prefers-reduced-motion: reduce) {
  .ss-generating,
  .ss-shimmer {
    animation: none;
  }
}
.ss-words .ant-btn-link {
  padding-inline: 0;
}
.ss-results {
  min-height: 240px;
}
.ss-scroll {
  overflow: auto;
}
.ss-scroll--loading {
  overflow-y: hidden;
}
.ss-guide-icon {
  font-size: 0.36rem;
  color: var(--dm-primary);
}
.ss-guide-text {
  color: var(--dm-text);
  font-weight: 500;
}
.ss-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
.ss-card {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  overflow: hidden;
}
.ss-card:hover,
.ss-card--selected {
  border-color: var(--dm-primary);
}
.ss-preview {
  position: relative;
  aspect-ratio: 16/9;
}
.ss-check,
.ss-score {
  position: absolute;
  top: 10px;
}
.ss-check {
  left: 12px;
}
.ss-score {
  right: 10px;
  pointer-events: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  background: rgba(0, 0, 0, 0.3);
  color: white;
  border-radius: 50%;
}
.ss-name {
  color: var(--dm-text);
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.ss-footer {
  flex-shrink: 0;
}
@media (max-width: 1280px) {
  .ss-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 960px) {
  .ss-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 680px) {
  .ss-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
