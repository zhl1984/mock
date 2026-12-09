<script setup lang="ts">
import {
  computed,
  h,
  inject,
  onMounted,
  ref,
  shallowRef,
  type Component,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { message, Modal } from "ant-design-vue";
import {
  CheckSquareOutlined,
  ClearOutlined,
  DeleteOutlined,
  DownloadOutlined,
  ExclamationCircleFilled,
  ImportOutlined,
  PlusOutlined,
  SearchOutlined,
  SelectOutlined,
} from "@ant-design/icons-vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import {
  createCandidateLibraryApi,
  type CandidateLibraryItem,
  type ImageDetail,
} from "@/api/scenario-search";
import SearchResultThumbnail from "../components/SearchResultThumbnail.vue";
import SearchImageDetail from "../components/SearchImageDetail.vue";
import ExportManifestModal, {
  type ExportManifestPayload,
} from "./components/ExportManifestModal.vue";

type ToolbarActionKey =
  | "current"
  | "selectAll"
  | "clear"
  | "clearLibrary"
  | "exportList"
  | "importDataset"
  | "generateDataset";

interface ToolbarAction {
  key: ToolbarActionKey;
  title: string;
  icon: Component;
  type?: "primary" | "default";
  danger?: boolean;
  disabled: boolean;
}

const { t } = useI18n();
const router = useRouter();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
const api = createCandidateLibraryApi();

/** 将候选库子键映射到场景检索语言包。 */
const libraryLabel = (key: string) =>
  t(`scenarioSearch.candidateLibrary.${key}`);

const keyword = ref("");
const items = shallowRef<CandidateLibraryItem[]>([]);
const matchedIds = shallowRef<number[]>([]);
const selected = ref(new Set<number>());
const total = ref(0);
const page = ref(1);
const size = ref(20);
const loading = ref(false);
const previewIndex = ref<number>();
const exportModalOpen = ref(false);
const exporting = ref(false);
const scrollArea = ref<HTMLElement>();
const pageSizeOptions = ["10", "20", "50", "100"];
let listRequest = 0;

/** 详情预览所需的固定占位记录 ID（候选库按样本 ID 独立加载详情）。 */
const CANDIDATE_RECORD_ID = 0;

/** 顶部右侧七个批量操作按钮，按需求顺序排列并统一控制禁用与危险态。 */
const toolbarActions = computed<ToolbarAction[]>(() => {
  const hasItems = items.value.length > 0;
  const hasMatched = matchedIds.value.length > 0;
  const hasSelected = selected.value.size > 0;
  return [
    {
      key: "current",
      title: t("scenarioSearch.current"),
      icon: CheckSquareOutlined,
      disabled: loading.value || !hasItems,
    },
    {
      key: "selectAll",
      title: t("scenarioSearch.selectAll"),
      icon: SelectOutlined,
      disabled: loading.value || !hasMatched,
    },
    {
      key: "clear",
      title: t("scenarioSearch.clear"),
      icon: ClearOutlined,
      disabled: loading.value || !hasSelected,
    },
    {
      key: "clearLibrary",
      title: libraryLabel("clearLibrary"),
      icon: DeleteOutlined,
      danger: true,
      disabled: loading.value || total.value === 0,
    },
    {
      key: "exportList",
      title: libraryLabel("exportList"),
      icon: DownloadOutlined,
      // 导出弹窗支持“整个候选库”，只要候选库非空即可打开。
      disabled: loading.value || total.value === 0,
    },
    {
      key: "importDataset",
      title: libraryLabel("importDataset"),
      icon: ImportOutlined,
      disabled: loading.value || !hasSelected,
    },
    {
      key: "generateDataset",
      title: libraryLabel("generateDataset"),
      icon: PlusOutlined,
      // 有选中图片时突出显示主操作按钮。
      type: hasSelected ? "primary" : "default",
      disabled: loading.value || !hasSelected,
    },
  ];
});

/** 按当前搜索词和分页条件拉取候选库列表，并丢弃过期响应。 */
async function loadList() {
  const request = ++listRequest;
  loading.value = true;
  try {
    const result = await api.list(keyword.value, {
      pageNo: page.value,
      pageSize: size.value,
    });
    if (request !== listRequest) return;
    // 删除导致当前页超出总页数时，自动回退到最后一页重新加载。
    const maxPage = Math.max(1, Math.ceil(result.total / size.value));
    if (result.total > 0 && page.value > maxPage) {
      page.value = maxPage;
      await loadList();
      return;
    }
    items.value = result.items;
    matchedIds.value = result.allIds;
    total.value = result.total;
    scrollArea.value?.scrollTo({ top: 0 });
  } catch (error) {
    if (request === listRequest) {
      items.value = [];
      matchedIds.value = [];
      total.value = 0;
      message.error(
        error instanceof Error ? error.message : t("scenarioSearch.error"),
      );
    }
  } finally {
    if (request === listRequest) loading.value = false;
  }
}

/** 搜索词变更或提交时回到第一页重新查询。 */
function handleSearch() {
  page.value = 1;
  void loadList();
}

/** 切换页码或每页条数；更改页大小时回到第一页，跨页勾选保持不变。 */
function handlePage(next: number, nextSize: number) {
  if (loading.value) return;
  page.value = size.value === nextSize ? next : 1;
  size.value = nextSize;
  void loadList();
}

/** 生成底部分页区间文案。 */
function showTotal(count: number, range: [number, number]) {
  return t("scenarioSearch.range", {
    start: range[0],
    end: range[1],
    total: count,
  });
}

/** 切换单张样本的选中状态，保持跨页勾选有效。 */
function handleToggle(id: number) {
  const next = new Set(selected.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  selected.value = next;
}

/** 点击卡片图片打开与场景检索一致的图片详情预览。 */
function handlePreview(index: number) {
  previewIndex.value = index;
}

/** 适配 SearchImageDetail 的加载签名，忽略占位 recordId 直接按样本 ID 查询。 */
function handleLoadDetail(frameId: number): Promise<ImageDetail> {
  return api.detail(frameId);
}

/** 将当前页全部样本加入已选集合。 */
function handleSelectCurrentPage() {
  const next = new Set(selected.value);
  items.value.forEach((item) => next.add(item.id));
  selected.value = next;
}

/** 将当前筛选条件下的全部样本加入已选集合。 */
function handleSelectAll() {
  const next = new Set(selected.value);
  matchedIds.value.forEach((id) => next.add(id));
  selected.value = next;
}

/** 清空当前所有勾选状态。 */
function handleClearSelection() {
  selected.value = new Set();
}

/** 弹出删除确认框并移除单条候选样本。 */
function handleRemoveItem(item: CandidateLibraryItem) {
  Modal.confirm({
    class: "app-delete-confirm",
    centered: true,
    width: 416,
    title: libraryLabel("removeItemTitle"),
    content: t("scenarioSearch.candidateLibrary.removeItemContent", {
      name: item.name,
    }),
    icon: h(ExclamationCircleFilled, { style: { color: "var(--dm-error)" } }),
    cancelText: t("common.cancel"),
    okText: t("common.confirmAction"),
    okType: "primary",
    okButtonProps: { danger: true },
    onOk: async () => {
      try {
        await api.remove(item.id);
        // 同步从已选集合中移除被删除的样本。
        if (selected.value.has(item.id)) {
          const next = new Set(selected.value);
          next.delete(item.id);
          selected.value = next;
        }
        message.success(libraryLabel("removed"));
        await loadList();
      } catch (error) {
        message.error(
          error instanceof Error ? error.message : t("scenarioSearch.error"),
        );
        throw error;
      }
    },
  });
}

/** 弹出删除确认框并清空候选库中的全部样本。 */
function handleClearLibrary() {
  Modal.confirm({
    class: "app-delete-confirm",
    centered: true,
    width: 416,
    title: libraryLabel("clearLibraryTitle"),
    content: t("scenarioSearch.candidateLibrary.clearLibraryContent", {
      count: total.value,
    }),
    icon: h(ExclamationCircleFilled, { style: { color: "var(--dm-error)" } }),
    cancelText: t("common.cancel"),
    okText: t("common.confirmAction"),
    okType: "primary",
    okButtonProps: { danger: true },
    onOk: async () => {
      try {
        await api.clear();
        selected.value = new Set();
        page.value = 1;
        message.success(libraryLabel("cleared"));
        await loadList();
      } catch (error) {
        message.error(
          error instanceof Error ? error.message : t("scenarioSearch.error"),
        );
        throw error;
      }
    },
  });
}

/** 打开导出候选清单弹窗。 */
function handleOpenExportModal() {
  exportModalOpen.value = true;
}

/** 根据弹窗所选范围和格式生成 CSV/JSON 文件并触发浏览器下载。 */
async function handleConfirmExport(payload: ExportManifestPayload) {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const targetIds =
      payload.scope === "selected" ? Array.from(selected.value) : undefined;
    const exported = await api.exportItems(targetIds);
    let content = "";
    let mimeType = "text/csv;charset=utf-8;";
    let filename = "candidate-library.csv";

    if (payload.format === "json") {
      // JSON 清单保留结构化字段，便于下游脚本解析。
      content = JSON.stringify(
        exported.map((item) => ({
          frameId: item.id,
          frameName: item.name,
          datasetName: item.datasetName,
          status: item.generated
            ? libraryLabel("statusGenerated")
            : libraryLabel("statusPending"),
          framePath: item.framePath,
          inheritAnnotation: payload.inheritAnnotation,
        })),
        null,
        2,
      );
      mimeType = "application/json;charset=utf-8;";
      filename = "candidate-library.json";
    } else {
      // CSV 清单添加 UTF-8 BOM，避免中文在 Excel 打开乱码。
      const header = [
        "frameId",
        "frameName",
        "datasetName",
        "status",
        "framePath",
      ];
      const rows = exported.map((item) => [
        String(item.id),
        item.name,
        item.datasetName,
        item.generated
          ? libraryLabel("statusGenerated")
          : libraryLabel("statusPending"),
        item.framePath,
      ]);
      content =
        "\ufeff" +
        [header, ...rows]
          .map((cols) =>
            cols.map((col) => `"${col.replace(/"/g, '""')}"`).join(","),
          )
          .join("\n");
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    exportModalOpen.value = false;
    message.success(
      t("scenarioSearch.candidateLibrary.exported", { count: exported.length }),
    );
  } catch (error) {
    message.error(
      error instanceof Error ? error.message : t("scenarioSearch.error"),
    );
  } finally {
    exporting.value = false;
  }
}

/** Mock 将已选样本导入已有数据集并刷新生成状态。 */
async function handleImportDataset() {
  const ids = Array.from(selected.value);
  if (!ids.length) return;
  try {
    const count = await api.importToDataset(ids);
    message.success(t("scenarioSearch.candidateLibrary.imported", { count }));
    await loadList();
  } catch (error) {
    message.error(
      error instanceof Error ? error.message : t("scenarioSearch.error"),
    );
  }
}

/** Mock 使用已选样本生成新数据集并刷新生成状态。 */
async function handleGenerateDataset() {
  const ids = Array.from(selected.value);
  if (!ids.length) return;
  try {
    const count = await api.generateDataset(ids);
    message.success(t("scenarioSearch.candidateLibrary.generated", { count }));
    await loadList();
  } catch (error) {
    message.error(
      error instanceof Error ? error.message : t("scenarioSearch.error"),
    );
  }
}

/** 分发顶部右侧七个图标按钮的点击动作。 */
function handleToolbarAction(key: ToolbarActionKey) {
  switch (key) {
    case "current":
      handleSelectCurrentPage();
      return;
    case "selectAll":
      handleSelectAll();
      return;
    case "clear":
      handleClearSelection();
      return;
    case "clearLibrary":
      handleClearLibrary();
      return;
    case "exportList":
      handleOpenExportModal();
      return;
    case "importDataset":
      void handleImportDataset();
      return;
    case "generateDataset":
      void handleGenerateDataset();
      return;
  }
}

/** 返回单张卡片的生成状态展示文案。 */
function statusText(item: CandidateLibraryItem) {
  return item.generated
    ? libraryLabel("statusGenerated")
    : libraryLabel("statusPending");
}

/** 设置“场景检索 / 候选库”两级面包屑并加载首批候选库数据。 */
onMounted(() => {
  const parent = router.resolve({ name: "scenario-search" });
  void setBreadcrumb?.((_previous, current) => [
    { title: t(parent.meta.titleKey ?? ""), path: parent.fullPath },
    { title: t(current.meta.titleKey ?? ""), path: current.fullPath },
  ]);
  void loadList();
});
</script>

<template>
  <section class="candidate-library flex-column flex-1 pd-20 gap-16">
    <header class="flex-between flex-wrap gap-12">
      <h1 class="m-0 font-xl cl-title">{{ t("scenarioSearch.library") }}</h1>
      <div class="flex items-center flex-wrap gap-8">
        <a-input
          v-model:value="keyword"
          class="cl-search"
          allow-clear
          :placeholder="libraryLabel('searchPlaceholder')"
          :aria-label="libraryLabel('searchPlaceholder')"
          @press-enter="handleSearch"
          @change="handleSearch"
        >
          <template #prefix>
            <SearchOutlined class="cl-search-icon" />
          </template>
        </a-input>
        <span class="cl-selected font-base">{{
          t("scenarioSearch.selected", { count: selected.size })
        }}</span>
        <a-tooltip
          v-for="action in toolbarActions"
          :key="action.key"
          :title="action.title"
        >
          <a-button
            class="icon-btn"
            :type="action.type"
            :danger="action.danger"
            :disabled="action.disabled"
            :aria-label="action.title"
            @click="handleToolbarAction(action.key)"
          >
            <component :is="action.icon" />
          </a-button>
        </a-tooltip>
      </div>
    </header>

    <div
      ref="scrollArea"
      class="ss-scroll cl-scroll flex-1"
      :aria-busy="loading"
    >
      <div v-if="loading" class="cl-grid gap-16" aria-hidden="true">
        <div v-for="n in size" :key="n" class="cl-card">
          <div class="cl-preview cl-shimmer"></div>
          <div
            class="cl-skeleton-caption flex-column justify-center pd-12 gap-8"
          >
            <span class="cl-skeleton-line cl-shimmer"></span>
            <span
              class="cl-skeleton-line cl-skeleton-line--short cl-shimmer"
            ></span>
          </div>
        </div>
      </div>
      <div v-else-if="!items.length" class="full flex-center">
        <a-empty :description="libraryLabel('empty')" />
      </div>
      <div v-else class="cl-grid gap-16">
        <article
          v-for="(item, index) in items"
          :key="item.id"
          class="cl-card"
          :class="{ 'cl-card--selected': selected.has(item.id) }"
        >
          <div class="cl-preview">
            <SearchResultThumbnail
              :src="item.url"
              :name="item.name"
              @preview="handlePreview(index)"
            />
            <a-checkbox
              class="cl-check"
              :aria-label="item.name"
              :checked="selected.has(item.id)"
              @change="handleToggle(item.id)"
            />
          </div>
          <div class="cl-meta flex items-center pd-12 gap-8">
            <div class="flex-column flex-1 gap-4">
              <span class="cl-name font-sm" :title="item.name">{{
                item.name
              }}</span>
              <span
                class="cl-status font-xs"
                :class="{ 'cl-status--generated': item.generated }"
                >{{ statusText(item) }}</span
              >
            </div>
            <a-tooltip :title="libraryLabel('removeItem')">
              <a-button
                class="icon-btn"
                type="text"
                danger
                :aria-label="libraryLabel('removeItem')"
                @click="handleRemoveItem(item)"
              >
                <DeleteOutlined />
              </a-button>
            </a-tooltip>
          </div>
        </article>
      </div>
    </div>

    <footer class="cl-footer flex justify-end">
      <a-pagination
        :disabled="loading"
        :current="page"
        :page-size="size"
        :total="total"
        :page-size-options="pageSizeOptions"
        show-size-changer
        :show-total="showTotal"
        @change="handlePage"
      />
    </footer>

    <SearchImageDetail
      v-if="previewIndex !== undefined"
      :items="items"
      :initial-index="previewIndex"
      :record-id="CANDIDATE_RECORD_ID"
      :load-detail="handleLoadDetail"
      :offset="(page - 1) * size"
      :total="total"
      @close="previewIndex = undefined"
    />

    <ExportManifestModal
      :open="exportModalOpen"
      :selected-count="selected.size"
      :total-count="total"
      :submitting="exporting"
      @close="exportModalOpen = false"
      @confirm="handleConfirmExport"
    />
  </section>
</template>

<style scoped>
.candidate-library {
  background: var(--dm-bg-container);
  border-radius: 8px;
  min-height: 240px;
}
.cl-title {
  color: var(--dm-text);
  font-weight: 600;
}
.cl-search {
  width: 220px;
}
.cl-search-icon {
  color: var(--dm-text-3);
}
.cl-selected {
  color: var(--dm-text-2);
  white-space: nowrap;
}
.icon-btn :deep(.anticon svg) {
  width: 16px;
  height: 16px;
}
.cl-scroll {
  overflow: auto;
  padding-right: 4px;
}
.cl-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
.cl-card {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  overflow: hidden;
  background: var(--dm-bg-container);
  transition: border-color 0.2s ease;
}
.cl-card:hover,
.cl-card--selected {
  border-color: var(--dm-primary);
}
.cl-preview {
  position: relative;
  aspect-ratio: 16 / 9;
}
.cl-check {
  position: absolute;
  top: 10px;
  left: 12px;
}
.cl-meta {
  min-height: 64px;
}
.cl-name {
  color: var(--dm-primary);
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.cl-status {
  color: var(--dm-text-3);
}
.cl-status--generated {
  color: var(--dm-success);
}
.cl-shimmer {
  background: linear-gradient(
      90deg,
      var(--dm-fill-2) 25%,
      var(--dm-fill-4) 50%,
      var(--dm-fill-2) 75%
    )
    0 50% / 200% 100%;
  animation: cl-flow 1.4s linear infinite;
}
@keyframes cl-flow {
  to {
    background-position: -200% 50%;
  }
}
.cl-skeleton-caption {
  min-height: 64px;
}
.cl-skeleton-line {
  width: 78%;
  height: 12px;
  border-radius: 4px;
}
.cl-skeleton-line--short {
  width: 36%;
}
.cl-footer {
  flex-shrink: 0;
}
@media (prefers-reduced-motion: reduce) {
  .cl-shimmer {
    animation: none;
  }
}
@media (max-width: 1280px) {
  .cl-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 960px) {
  .cl-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 680px) {
  .cl-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
