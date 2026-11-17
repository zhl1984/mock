<script setup lang="ts">
import { computed, inject, onMounted, ref, watch } from "vue";
import { useUserStore } from "@/stores/user";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { TABLE_PAGE_SIZE, TABLE_PAGE_SIZE_OPTIONS } from "@/constants/table";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message, Modal } from "ant-design-vue";
import {
  DownloadOutlined,
  ImportOutlined,
  PlusOutlined,
  SearchOutlined,
  CheckSquareOutlined,
  SelectOutlined,
  ClearOutlined,
  DeleteOutlined,
} from "@ant-design/icons-vue";
import {
  removeCandidates,
  exportCandidates,
  type InheritanceInput,
  type AppendCandidatesResult,
} from "@/api/semantic-search";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useSearchText } from "@/views/semantic-search/useText";
import SearchImageGrid from "@/views/semantic-search/components/SearchImageGrid.vue";
import SearchImageDetail from "@/views/semantic-search/components/SearchImageDetail.vue";
import { useDatasetStore } from "@/stores/dataset";
import AppendDatasetModal from "./components/AppendDatasetModal.vue";
import AnnotationInheritance from "@/views/semantic-search/components/AnnotationInheritance.vue";
const user = useUserStore();
const canExport = computed(() => {
  if (user.user?.roleCode === "R0") return true;
  /** 二级候选入口沿用独立导出权限，不能依赖固定菜单深度。 */
  function hasExport(nodes: typeof user.menus): boolean {
    return nodes.some(
      (node) =>
        node.permissionKey === "semantic-candidates-export" ||
        hasExport(node.children),
    );
  }
  return hasExport(user.menus);
});
const store = useSemanticSearchStore();
const router = useRouter();
const { tr } = useSearchText();
const selected = ref<string[]>([]);
const page = ref(1);
const pageSize = ref(TABLE_PAGE_SIZE);
const detailId = ref<string>();
const exportOpen = ref(false);
const appendOpen = ref(false);
const appendIds = ref<string[]>([]);
const exporting = ref(false);
const clearing = ref(false);
const format = ref<"csv" | "json">("csv");
const scope = ref<"selected" | "all">("selected");
const keyword = ref("");
const inheritanceReady = ref(true);
const inherit = ref<InheritanceInput>({
  enabled: false,
  templateId: "",
  projectIds: [],
  choices: {},
});
const ids = computed(() =>
  store.candidates
    .filter(
      (c) =>
        !keyword.value ||
        c.sampleId.includes(keyword.value) ||
        c.contexts.some((x) => x.query.includes(keyword.value)),
    )
    .map((c) => c.sampleId),
);
const allIds = computed(() => store.candidates.map((c) => c.sampleId));
const pageIds = computed(() =>
  ids.value.slice(
    (page.value - 1) * pageSize.value,
    page.value * pageSize.value,
  ),
);
/** 空页不显示已全选状态，跨页勾选只按当前页成员判断。 */
const allPageSelected = computed(
  () =>
    pageIds.value.length > 0 &&
    pageIds.value.every((id) => selected.value.includes(id)),
);
const generated = computed(() =>
  Object.fromEntries(
    store.candidates.map((c) => [c.sampleId, c.generatedIds.length]),
  ),
);
const exportIds = computed(() =>
  scope.value === "all" ? allIds.value : selected.value,
);
/** 保存后整体刷新；失败时保持已有候选及勾选。 */
async function load() {
  try {
    await store.refresh();
  } catch {
    message.error(tr("loadFailed"));
  }
}
/** 候选勾选跨页保留，生成只使用显式选择。 */
function toggle(id: string) {
  selected.value = selected.value.includes(id)
    ? selected.value.filter((i) => i !== id)
    : [...selected.value, id];
}
/** 当前页图标切换全选与取消，保留其他页已选择的成员。 */
function handleSelectPage(): void {
  if (allPageSelected.value) {
    selected.value = selected.value.filter((id) => !pageIds.value.includes(id));
  } else {
    selected.value = [...new Set([...selected.value, ...pageIds.value])];
  }
}
/** 全选覆盖当前筛选的全部页，不扩大到被筛掉的候选。 */
function handleSelectAll(): void {
  selected.value = [...ids.value];
}
/** 一次清空当前保留的跨页选择。 */
function handleClearSelection(): void {
  selected.value = [];
}
/** 全库移除不受筛选和勾选影响，确认后保存，失败保留当前选择。 */
function handleClearCandidates(): void {
  if (!allIds.value.length || store.loading || clearing.value) return;
  Modal.confirm({
    title: tr("clearCandidates"),
    content: tr("clearCandidatesContent"),
    centered: true,
    okText: tr("confirm"),
    cancelText: tr("cancel"),
    okButtonProps: { danger: true },
    onOk: async () => {
      // 保存期间禁止再次提交，接口失败时保留候选及勾选供重试。
      if (clearing.value) return;
      clearing.value = true;
      try {
        await removeCandidates([...allIds.value]);
        selected.value = [];
        detailId.value = undefined;
        await load();
        message.success(tr("candidatesCleared"));
      } catch (error) {
        message.error(error instanceof Error ? error.message : tr("failed"));
        throw error;
      } finally {
        clearing.value = false;
      }
    },
  });
}
/** 移除先确认，不涉及原图及已生成数据集。 */
function remove(id: string) {
  Modal.confirm({
    title: tr("removeTitle"),
    content: tr("removeContent"),
    centered: true,
    okButtonProps: { danger: true },
    onOk: async () => {
      await removeCandidates([id]);
      selected.value = selected.value.filter((i) => i !== id);
      await load();
    },
  });
}
/** 选中集合通过路由传递，生成页仍从文件重新校验候选归属。 */
function generate() {
  if (!selected.value.length) return;
  void router.push({
    path: "/semantic-candidates/create",
    query: { samples: selected.value.join(",") },
  });
}
/** 打开时冻结本批成员，弹窗取消不修改原有跨页勾选。 */
function handleAppendOpen(): void {
  if (!selected.value.length || store.loading) return;
  appendIds.value = [...selected.value];
  appendOpen.value = true;
}
/** 追加已由服务端提交；刷新失败单独提示，避免再次执行同一批写入。 */
async function handleAppendComplete(
  result: AppendCandidatesResult,
): Promise<void> {
  appendOpen.value = false;
  selected.value = selected.value.filter((id) => !appendIds.value.includes(id));
  detailId.value = undefined;
  message.success(
    tr("appendSucceeded", {
      added: result.added,
      skipped: result.skipped,
      removed: result.removed,
    }),
  );
  const refreshed = await Promise.allSettled([
    store.refresh(),
    useDatasetStore().refresh(),
  ]);
  if (refreshed.some((item) => item.status === "rejected"))
    message.warning(tr("appendRefreshFailed"));
}
/** 下载只包含清单，文件内容由业务API生成，空选择不被默认为导出全部。 */
async function handleExport() {
  if (!canExport.value) {
    message.warning(tr("exportForbidden"));
    return;
  }
  if (!exportIds.value.length) {
    message.warning(tr("noSelection"));
    return;
  }
  if (!inheritanceReady.value) {
    message.warning(tr("inheritIncomplete"));
    return;
  }
  exporting.value = true;
  try {
    const content = await exportCandidates([...exportIds.value], format.value, {
      ...inherit.value,
      projectIds: [...inherit.value.projectIds],
      choices: { ...inherit.value.choices },
    });
    const url = URL.createObjectURL(
      new Blob([content], {
        type:
          format.value === "json"
            ? "application/json"
            : "text/csv;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `candidates-${new Date().toISOString().slice(0, 10)}.${format.value}`;
    link.click();
    URL.revokeObjectURL(url);
    exportOpen.value = false;
    message.success(tr("exported"));
  } catch (error) {
    message.error(error instanceof Error ? error.message : tr("failed"));
  } finally {
    exporting.value = false;
  }
}
const route = useRoute();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
const { t } = useI18n();
/** 二级页面固定完整面包屑，不依赖布局注入的旧标题。 */
onMounted(() => {
  setBreadcrumb?.(() => [
    { path: "/scene-search", title: tr("title") },
    { path: route.fullPath, title: tr("candidates") },
  ]);
  void load();
});
/** 平台分页文案及选项保持同源，仅管理当前页面数据范围。 */
function formatTotal(total: number, range: [number, number]) {
  return t("ruleCenter.pagination", { start: range[0], end: range[1], total });
}
/** Ant原生分页更改同步到图库，不维护第二套控件样式。 */
function handlePage(current: number, size: number) {
  page.value = current;
  pageSize.value = size;
}
// 删除候选或筛选后收紧页码，避免停留在已不存在的页。
watch(
  () => ids.value.length,
  (count) => {
    page.value = Math.min(
      page.value,
      Math.max(1, Math.ceil(count / pageSize.value)),
    );
  },
);
</script>
<template>
  <main class="semantic-candidates-page">
    <a-card :bordered="false" class="scp-card">
      <div
        class="scp-heading flex-between items-center flex-wrap gap-16 m-b-16"
      >
        <div>
          <h1 class="font-xl font-bold m-0">
            {{ tr("candidates") }}
          </h1>
        </div>
        <div class="scp-actions items-center gap-8">
          <a-input
            v-model:value="keyword"
            allow-clear
            :placeholder="tr('sourceQueries')"
            class="management-list-search"
            @change="page = 1"
            ><template #prefix><SearchOutlined /></template
          ></a-input>
          <div class="scp-selection items-center gap-8">
            <span>{{ tr("selected", { count: selected.length }) }}</span>
            <a-tooltip :title="tr('selectPage')">
              <a-button
                class="scp-icon-button"
                :aria-label="tr('selectPage')"
                :aria-pressed="allPageSelected"
                :type="allPageSelected ? 'primary' : 'default'"
                :disabled="!pageIds.length || store.loading"
                @click="handleSelectPage"
                ><template #icon><CheckSquareOutlined /></template
              ></a-button>
            </a-tooltip>
            <a-tooltip :title="tr('selectAllResults')">
              <a-button
                class="scp-icon-button"
                :aria-label="tr('selectAllResults')"
                :disabled="!ids.length || store.loading"
                @click="handleSelectAll"
                ><template #icon><SelectOutlined /></template
              ></a-button>
            </a-tooltip>
            <a-tooltip :title="tr('clearSelection')">
              <a-button
                class="scp-icon-button"
                :aria-label="tr('clearSelection')"
                :disabled="!selected.length || store.loading"
                @click="handleClearSelection"
                ><template #icon><ClearOutlined /></template
              ></a-button>
            </a-tooltip>
            <a-tooltip :title="tr('clearCandidates')">
              <a-button
                class="scp-icon-button"
                danger
                :aria-label="tr('clearCandidates')"
                :loading="clearing"
                :disabled="!allIds.length || store.loading || clearing"
                @click="handleClearCandidates"
                ><template #icon><DeleteOutlined /></template
              ></a-button>
            </a-tooltip>
            <a-tooltip :title="tr('export')">
              <a-button
                class="scp-icon-button"
                :aria-label="tr('export')"
                :disabled="!allIds.length || !canExport"
                @click="exportOpen = true"
                ><template #icon><DownloadOutlined /></template
              ></a-button>
            </a-tooltip>
            <a-tooltip :title="tr('appendExisting')">
              <a-button
                class="scp-icon-button"
                :aria-label="tr('appendExisting')"
                :disabled="!selected.length || store.loading"
                @click="handleAppendOpen"
                ><template #icon><ImportOutlined /></template
              ></a-button>
            </a-tooltip>
            <a-tooltip :title="tr('generate')">
              <a-button
                class="scp-icon-button"
                type="primary"
                :aria-label="tr('generate')"
                :disabled="!selected.length || store.loading"
                @click="generate"
                ><template #icon><PlusOutlined /></template
              ></a-button>
            </a-tooltip>
          </div>
        </div>
      </div>
      <a-spin :spinning="store.loading" wrapper-class-name="scp-body">
        <div class="scp-gallery">
          <a-result v-if="store.error" status="error" :title="tr('loadFailed')"
            ><template #extra
              ><a-button @click="load">{{ tr("retry") }}</a-button></template
            ></a-result
          >
          <template v-if="ids.length"
            ><SearchImageGrid
              :ids="pageIds"
              :selected="selected"
              :candidate-ids="allIds"
              :generated="generated"
              removable
              @select="toggle"
              @open="detailId = $event"
              @remove="remove"
            />
          </template>
          <a-empty
            v-else
            class="scp-empty"
            :description="tr('emptyCandidates')"
          />
        </div>
      </a-spin>
      <div v-if="ids.length" class="scp-pagination flex justify-end m-t-20">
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
    </a-card>
    <AppendDatasetModal
      :open="appendOpen"
      :sample-ids="appendIds"
      @cancel="appendOpen = false"
      @complete="handleAppendComplete"
    />
    <SearchImageDetail
      :ids="ids"
      :sample-id="detailId"
      @close="detailId = undefined"
      @move="detailId = $event"
    />
    <a-modal
      :open="exportOpen"
      :title="tr('exportTitle')"
      :width="720"
      :confirm-loading="exporting"
      :ok-button-props="{ disabled: !inheritanceReady }"
      :ok-text="tr('export')"
      centered
      @ok="handleExport"
      @cancel="exportOpen = false"
    >
      <a-form layout="vertical"
        ><a-form-item :label="tr('exportScope')"
          ><a-radio-group v-model:value="scope"
            ><a-radio value="selected"
              >{{ tr("selectedScope") }} ({{ selected.length }})</a-radio
            ><a-radio value="all"
              >{{ tr("allScope") }} ({{ allIds.length }})</a-radio
            ></a-radio-group
          ></a-form-item
        ><a-form-item :label="tr('format')"
          ><a-radio-group v-model:value="format"
            ><a-radio value="csv">CSV</a-radio
            ><a-radio value="json">JSON</a-radio></a-radio-group
          ></a-form-item
        ><AnnotationInheritance
          v-model="inherit"
          :ids="exportIds"
          :disabled="exporting"
          @ready-change="inheritanceReady = $event"
      /></a-form>
    </a-modal>
  </main>
</template>
<style scoped>
.semantic-candidates-page {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.scp-card {
  width: 100%;
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.scp-card :deep(.ant-card-body) {
  flex: 1;
  min-width: 0;
  min-height: 0;
  padding: 20px;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  overflow: hidden;
}
/* Card的清浮动伪元素也是Grid子项，本页不用浮动，避免占掉标题行。 */
.scp-card > :deep(.ant-card-body)::before,
.scp-card > :deep(.ant-card-body)::after {
  display: none;
}
.scp-heading {
  grid-row: 1;
  min-height: 32px;
  flex-shrink: 0;
}
.scp-card :deep(.scp-body) {
  grid-row: 2;
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
/* 加载容器也允许收缩，结果仅在内部滚动，底部分页保持在卡片内。 */
.scp-card :deep(.scp-body > .ant-spin-container) {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.scp-gallery {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.scp-gallery:has(> .scp-empty) {
  display: flex;
  align-items: center;
  justify-content: center;
}
.scp-muted {
  color: var(--dm-text-3);
}
.scp-actions {
  margin-left: auto;
  min-width: 0;
  justify-content: flex-start;
  max-width: 100%;
  overflow-x: auto;
}
/* Ant输入默认100%宽度会挤占整组；明确宽度避免左侧被溢出对齐裁掉。 */
.scp-actions > :deep(.ant-input-affix-wrapper) {
  flex: 0 0 240px;
  width: 240px;
}
/* 选择摘要和五个图标保持一行，窄屏不压缩操作热区。 */
.scp-selection {
  flex-shrink: 0;
  white-space: nowrap;
}
/* 与场景检索共用32px图标外框规则，加载和禁用状态不挤压按钮。 */
.scp-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 32px;
  width: 32px;
  min-width: 32px;
  height: 32px;
  padding: 0;
}
.scp-empty {
  padding: 80px 0;
}
.scp-pagination {
  grid-row: 3;
  min-height: 32px;
  flex-shrink: 0;
  align-items: center;
}
/* 与检索页一致，仅改变菜单展开方向，保持原生分页外观。 */
.scp-pagination :deep(.ant-pagination-options) {
  position: relative;
}
.scp-pagination :deep(.ant-select-dropdown) {
  top: auto !important;
  bottom: calc(100% + 4px);
}
</style>
