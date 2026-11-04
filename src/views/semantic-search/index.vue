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
  PlusOutlined,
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
/** 快捷词复用同一查询，不维护第二套结果。 */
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
/** 当前页全选与全部结果选择都基于已返回的固定快照。 */
function selectPage(event: { target: { checked: boolean } }) {
  if (event.target.checked)
    selected.value = [...new Set([...selected.value, ...pageIds.value])];
  else
    selected.value = selected.value.filter((id) => !pageIds.value.includes(id));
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
        <div class="flex-between items-center gap-16 m-b-20">
          <h1 class="font-xl font-bold m-0">{{ tr("title") }}</h1>
          <div class="items-center gap-8">
            <a-button @click="openHistory"
              ><HistoryOutlined />{{ tr("history") }}</a-button
            ><a-button @click="router.push('/semantic-candidates')"
              ><InboxOutlined />{{ tr("candidates")
              }}<span v-if="store.candidates.length"
                >({{ store.candidates.length }})</span
              ></a-button
            >
          </div>
        </div>
        <div class="ssp-search items-center gap-12">
          <a-input
            v-model:value="query.text"
            size="large"
            allow-clear
            :placeholder="tr('queryPlaceholder')"
            :aria-label="tr('query')"
            @press-enter="handleSearch"
            ><template #prefix><SearchOutlined /></template></a-input
          ><a-button
            type="primary"
            size="large"
            :loading="busy"
            @click="handleSearch"
            >{{ tr("search") }}</a-button
          >
        </div>
        <div class="ssp-examples items-center flex-wrap gap-8 m-t-12">
          <span class="font-sm ssp-muted">{{ tr("example") }}</span
          ><a-button
            v-for="key in ['night', 'junction', 'highway']"
            :key="key"
            type="link"
            size="small"
            @click="handleExample(tr(key))"
            >{{ tr(key) }}</a-button
          >
        </div>
        <a-divider class="m-y-16" />
        <div class="ssp-filters flex flex-wrap gap-16">
          <label class="ssp-field"
            ><span class="font-sm">{{ tr("scene") }}</span
            ><a-select
              v-model:value="query.sceneId"
              :options="sceneOptions"
              :placeholder="tr('selectScene')"
              @change="handleScene"
          /></label>
          <label class="ssp-field ssp-field--datasets"
            ><span class="font-sm">{{ tr("dataset") }}</span
            ><a-select
              v-model:value="query.datasetIds"
              mode="multiple"
              max-tag-count="responsive"
              :options="datasetOptions"
              :placeholder="tr('selectDatasets')"
          /></label>
          <label class="ssp-field"
            ><span class="font-sm">{{ tr("candidateState") }}</span
            ><a-select
              v-model:value="query.candidate"
              :options="candidateOptions"
          /></label>
          <label class="ssp-field ssp-field--threshold"
            ><a-tooltip :title="tr('thresholdTip')"
              ><span class="font-sm">{{ tr("threshold") }}</span></a-tooltip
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
          </div>
        </div>
      </a-card>
      <a-card :bordered="false" class="ssp-results flex-1">
        <div
          class="ssp-heading flex-between items-center flex-wrap gap-12 m-b-16"
        >
          <div class="items-center flex-wrap gap-12">
            <h2 class="font-lg font-bold m-0">{{ tr("results") }}</h2>
          </div>
        </div>
        <a-skeleton v-if="busy" active :paragraph="{ rows: 8 }" />
        <template v-else-if="snapshot && ids.length">
          <div
            class="ssp-selection flex-between items-center flex-wrap gap-12 pd-12 m-b-16"
          >
            <div class="items-center flex-wrap gap-12">
              <a-checkbox
                :checked="pageIds.every((id) => selected.includes(id))"
                @change="selectPage"
                >{{ tr("selectPage") }}</a-checkbox
              ><a-button
                type="link"
                size="small"
                @click="selected = [...ids]"
                >{{ tr("selectAll", { count: ids.length }) }}</a-button
              ><span>{{ tr("selected", { count: selected.length }) }}</span
              ><a-button
                v-if="selected.length"
                type="link"
                size="small"
                @click="selected = []"
                >{{ tr("clearSelection") }}</a-button
              >
            </div>
            <a-button
              type="primary"
              :disabled="!selected.length"
              :loading="saving"
              @click="handleAdd()"
              ><PlusOutlined />{{ tr("add") }}</a-button
            >
          </div>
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
.ssp-search > .ant-btn {
  min-width: 100px;
}
.ssp-muted {
  color: var(--dm-text-3);
}
.ssp-filters {
  align-items: flex-end;
}
.ssp-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 180px;
}
.ssp-field--datasets {
  width: 280px;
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
  background: var(--dm-bg-layout);
  border-radius: 6px;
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
