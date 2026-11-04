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
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import {
  removeCandidates,
  exportCandidates,
  type InheritanceInput,
} from "@/api/semantic-search";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useSearchText } from "@/views/semantic-search/useText";
import SearchImageGrid from "@/views/semantic-search/components/SearchImageGrid.vue";
import SearchImageDetail from "@/views/semantic-search/components/SearchImageDetail.vue";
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
const exporting = ref(false);
const format = ref<"csv" | "json">("csv");
const scope = ref<"selected" | "all">("selected");
const keyword = ref("");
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
/** 当前页复选支持取消，跨页选择保持不变。 */
function selectPage(event: { target: { checked: boolean } }) {
  if (event.target.checked)
    selected.value = [...new Set([...selected.value, ...pageIds.value])];
  else
    selected.value = selected.value.filter((id) => !pageIds.value.includes(id));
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
            <span class="scp-count font-base">{{ allIds.length }}</span>
          </h1>
        </div>
        <div class="items-center gap-8">
          <a-input
            v-model:value="keyword"
            allow-clear
            :placeholder="tr('sourceQueries')"
            class="management-list-search"
            @change="page = 1"
            ><template #prefix><SearchOutlined /></template></a-input
          ><a-button
            :disabled="!allIds.length || !canExport"
            @click="exportOpen = true"
            ><DownloadOutlined />{{ tr("export") }}</a-button
          ><a-button
            type="primary"
            :disabled="!selected.length"
            @click="generate"
            ><PlusOutlined />{{ tr("generate") }}</a-button
          >
        </div>
      </div>
      <a-result v-if="store.error" status="error" :title="tr('loadFailed')"
        ><template #extra
          ><a-button @click="load">{{ tr("retry") }}</a-button></template
        ></a-result
      >
      <a-spin :spinning="store.loading" class="scp-body">
        <div class="scp-gallery">
          <template v-if="ids.length"
            ><div
              class="scp-toolbar flex-between items-center gap-12 pd-12 m-b-16"
            >
              <div class="items-center flex-wrap gap-12">
                <a-checkbox
                  :checked="pageIds.every((id) => selected.includes(id))"
                  @change="selectPage"
                  >{{ tr("selectPage") }}</a-checkbox
                ><a-button type="link" @click="selected = [...ids]">{{
                  tr("selectAll", { count: ids.length })
                }}</a-button
                ><span>{{ tr("selected", { count: selected.length }) }}</span
                ><a-button
                  v-if="selected.length"
                  type="link"
                  @click="selected = []"
                  >{{ tr("clearSelection") }}</a-button
                >
              </div>
            </div>
            <SearchImageGrid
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
      </a-spin>
    </a-card>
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
        ><AnnotationInheritance v-model="inherit" :ids="exportIds"
      /></a-form>
    </a-modal>
  </main>
</template>
<style scoped>
.semantic-candidates-page {
  height: 100%;
  min-height: 0;
  display: flex;
}
.scp-card {
  width: 100%;
  min-height: 0;
}
.scp-card :deep(.ant-card-body) {
  height: 100%;
  padding: 20px;
  display: flex;
  flex-direction: column;
}
.scp-heading {
  flex-shrink: 0;
}
.scp-body {
  flex: 1;
  min-height: 0;
}
.scp-body :deep(.ant-spin-container) {
  height: 100%;
  display: flex;
  flex-direction: column;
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
.scp-count,
.scp-muted {
  color: var(--dm-text-3);
}
.scp-count {
  font-weight: 400;
  margin-left: 8px;
}
.scp-toolbar {
  background: var(--dm-bg-layout);
  border-radius: 6px;
}
.scp-empty {
  padding: 80px 0;
}
.scp-pagination {
  flex-shrink: 0;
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
