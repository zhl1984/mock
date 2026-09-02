<script setup lang="ts">
import { computed, h, inject, ref } from "vue";
import { useI18n } from "vue-i18n";
import { message, Modal, type TableColumnsType } from "ant-design-vue";
import {
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  EyeOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { useScenarioStore } from "@/stores/scenario";
import { useUserStore } from "@/stores/user";
import { useRouter } from "vue-router";
import { deleteScenarioApi, type Scenario } from "@/api/scenario";
import ScenarioModal from "./components/ScenarioModal.vue";
import type { ScenarioModalMode } from "./scenario-form";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const store = useScenarioStore();
const router = useRouter();
const userStore = useUserStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const keyword = ref("");
const currentPage = ref(1);
const pageSize = 10;
const modalOpen = ref(false);

const scenarioButtons = computed(() => {
  const scenarioMenu = userStore.menus
    .flatMap((group) => group.children)
    .find((menu) => menu.permissionKey === "scenario-config");
  const buttons = (scenarioMenu?.children || []).filter(
    (item) => item.menuType === 3,
  );
  const routes = router.getRoutes();
  return buttons
    .map((button) => ({
      ...button,
      path: routes.find((record) =>
        (record.meta?.permissionKeys ?? [String(record.name)]).includes(
          button.permissionKey,
        ),
      )?.path,
    }))
    .filter((button) => button.path);
});

/** 跳转到场景配置菜单授权的扩展功能页面。 */
function handleScenarioButtonClick(scenarioButton: {
  path?: string;
  menuName: string;
}): void {
  const path = scenarioButton.path;
  if (!path) return;

  setLayoutPath?.((pathList) => {
    return [...pathList, { path, title: scenarioButton.menuName }];
  });

  void router.push(path);
}
const modalMode = ref<ScenarioModalMode>("create");
const activeScenario = ref<Scenario | null>(null);
const filteredScenarios = computed<Scenario[]>(() => {
  const value = keyword.value.trim().toLowerCase();
  // 无搜索条件时返回列表快照，避免表格内部操作影响 store 中的顺序。
  if (!value) return [...store.scenarios];
  return store.scenarios.filter((scenario) =>
    [scenario.name, scenario.labelingType, scenario.description]
      .join(" ")
      .toLowerCase()
      .includes(value),
  );
});
const scenarios = computed(() => {
  const start = (currentPage.value - 1) * pageSize;
  return filteredScenarios.value.slice(start, start + pageSize);
});
const columns = computed<TableColumnsType<Scenario>>(() => [
  {
    title: t("scenarioConfig.table.name"),
    dataIndex: "name",
    key: "name",
    width: 280,
  },
  {
    title: t("scenarioConfig.table.labelingType"),
    dataIndex: "labelingType",
    key: "labelingType",
  },
  { title: t("scenarioConfig.table.labels"), key: "labels" },
  { title: t("scenarioConfig.table.qualityPlan"), key: "qualityPlan" },
  { title: t("scenarioConfig.table.projects"), key: "projects" },
  {
    title: t("scenarioConfig.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 188,
  },
]);

/** Formats related names for compact table display. */
function formatNames(items: readonly { name: string }[]): string {
  return (
    items.map((item) => item.name).join(", ") ||
    t("scenarioConfig.empty.related")
  );
}

/** Resets pagination after the visible search criteria changes. */
function handleSearchInput(): void {
  currentPage.value = 1;
}

/** Changes the local page while retaining the current search keyword. */
function handlePageChange(page: number): void {
  currentPage.value = page;
}

/** 打开新增场景弹窗。 */
function handleCreate(): void {
  modalMode.value = "create";
  activeScenario.value = null;
  modalOpen.value = true;
}

/** 使用列表行数据打开查看、编辑或复制模式。 */
function handleOpenScenario(
  scenario: Scenario,
  mode: Exclude<ScenarioModalMode, "create">,
): void {
  modalMode.value = mode;
  activeScenario.value = scenario;
  modalOpen.value = true;
}

/** 弹窗保存完成后刷新全局场景列表。 */
function handleSaved(): void {
  void store.refresh();
}

/** 删除未被项目引用的场景，并在当前页清空时回退上一页。 */
function handleDeleteScenario(scenario: Scenario): void {
  if (scenario.projectList.length > 0) return;

  Modal.confirm({
    title: t("scenarioConfig.delete.title"),
    content: t("scenarioConfig.delete.confirm", { name: scenario.name }),
    icon: h(ExclamationCircleOutlined),
    okText: t("scenarioConfig.delete.actions.confirm"),
    cancelText: t("scenarioConfig.delete.actions.cancel"),
    okType: "danger",
    centered: true,
    async onOk() {
      const shouldGoPreviousPage =
        currentPage.value > 1 && scenarios.value.length === 1;
      try {
        await deleteScenarioApi(scenario.id);
        if (shouldGoPreviousPage) currentPage.value -= 1;
        await store.refresh();
        message.success(t("scenarioConfig.feedback.deleteSuccess"));
      } catch {
        message.error(t("scenarioConfig.feedback.deleteFailed"));
        throw new Error("Scenario deletion failed");
      }
    },
  });
}
</script>

<template>
  <main class="scenario-config-page">
    <a-card class="scp-summary" :bordered="false">
      <div class="scp-summary-content flex-between gap-24">
        <div>
          <div class="scp-category">{{ t("scenarioConfig.category") }}</div>
          <h1 class="scp-title">{{ t("scenarioConfig.title") }}</h1>
          <p class="scp-description">{{ t("scenarioConfig.description") }}</p>
        </div>
        <div class="scp-header-actions">
          <a-button
            v-for="button in scenarioButtons"
            :key="button.permissionKey"
            @click="handleScenarioButtonClick(button)"
          >
            {{ button.menuName }}
          </a-button>
          <a-button type="primary" @click="handleCreate">
            <template #icon><PlusOutlined /></template>
            {{ t("scenarioConfig.actions.create") }}
          </a-button>
        </div>
      </div>
    </a-card>

    <a-card class="scp-data m-t-16" :bordered="false">
      <a-input
        v-model:value="keyword"
        class="scp-search m-b-12"
        :placeholder="t('scenarioConfig.searchPlaceholder')"
        allow-clear
        @input="handleSearchInput"
      >
        <template #prefix><SearchOutlined /></template>
      </a-input>

      <a-table
        :columns="columns"
        :data-source="scenarios"
        :pagination="false"
        :loading="store.status === 'loading'"
        :scroll="{ x: 1120 }"
        row-key="id"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <strong class="scp-name">{{ record.name }}</strong>
            <span class="scp-row-description">{{ record.description }}</span>
          </template>
          <template v-else-if="column.key === 'labels'">{{
            formatNames(record.labelList)
          }}</template>
          <template v-else-if="column.key === 'qualityPlan'">{{
            t("scenarioConfig.qualityPlan", { id: record.qualityId })
          }}</template>
          <template v-else-if="column.key === 'projects'">{{
            formatNames(record.projectList)
          }}</template>
          <template v-else-if="column.key === 'actions'">
            <div class="table-actions">
              <a-tooltip :title="t('scenarioConfig.actions.view')">
                <a-button
                  :aria-label="t('scenarioConfig.actions.view')"
                  @click="handleOpenScenario(record as Scenario, 'view')"
                >
                  <template #icon><EyeOutlined /></template>
                </a-button>
              </a-tooltip>
              <a-tooltip
                :title="
                  record.projectList.length > 0
                    ? t('scenarioConfig.disabled.edit')
                    : t('scenarioConfig.actions.edit')
                "
              >
                <span>
                  <a-button
                    :disabled="record.projectList.length > 0"
                    :aria-label="t('scenarioConfig.actions.edit')"
                    @click="handleOpenScenario(record as Scenario, 'edit')"
                  >
                    <template #icon><EditOutlined /></template>
                  </a-button>
                </span>
              </a-tooltip>
              <a-tooltip
                :title="
                  record.projectList.length > 0
                    ? t('scenarioConfig.disabled.delete')
                    : t('scenarioConfig.actions.delete')
                "
              >
                <span>
                  <a-button
                    danger
                    :disabled="record.projectList.length > 0"
                    :aria-label="t('scenarioConfig.actions.delete')"
                    @click="handleDeleteScenario(record as Scenario)"
                  >
                    <template #icon><DeleteOutlined /></template>
                  </a-button>
                </span>
              </a-tooltip>
              <a-tooltip :title="t('scenarioConfig.actions.copy')">
                <a-button
                  :aria-label="t('scenarioConfig.actions.copy')"
                  @click="handleOpenScenario(record as Scenario, 'copy')"
                >
                  <template #icon><CopyOutlined /></template>
                </a-button>
              </a-tooltip>
            </div>
          </template>
        </template>
        <template #emptyText>
          <a-empty :description="t('scenarioConfig.empty.default')" />
        </template>
      </a-table>

      <div class="scp-pagination flex justify-end pd-16">
        <span>{{
          t("scenarioConfig.pagination", {
            start: scenarios.length > 0 ? (currentPage - 1) * pageSize + 1 : 0,
            end: (currentPage - 1) * pageSize + scenarios.length,
            total: filteredScenarios.length,
          })
        }}</span>
        <a-pagination
          :current="currentPage"
          :page-size="pageSize"
          :total="filteredScenarios.length"
          :show-size-changer="false"
          @change="handlePageChange"
        />
      </div>
    </a-card>
    <ScenarioModal
      v-model:open="modalOpen"
      :mode="modalMode"
      :scenario="activeScenario"
      @saved="handleSaved"
    />
  </main>
</template>

<style scoped lang="less">
.scenario-config-page {
  min-height: 100%;
  color: var(--dm-text);
}
.scp-summary,
.scp-data {
  background: var(--dm-bg-container);
}
.scp-summary-content {
  align-items: center;
}
.scp-header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}
.scp-category {
  margin-bottom: 8px;
  color: var(--dm-primary);
  font-size: 0.12rem;
  font-weight: 600;
}
.scp-title {
  margin: 0;
  color: var(--dm-text);
  font-size: 0.28rem;
  line-height: 1.35;
}
.scp-description,
.scp-row-description {
  color: var(--dm-text-3);
}
.scp-description {
  margin: 8px 0 0;
}
.scp-search {
  width: min(5.2rem, 100%);
}
.scp-name,
.scp-row-description {
  display: block;
}
.scp-name {
  color: var(--dm-text);
}
.scp-row-description {
  margin-top: 4px;
  line-height: 1.5;
}
.scp-pagination {
  align-items: center;
  gap: 20px;
  border-top: 1px solid var(--dm-border-2);
  color: var(--dm-text-2);
}
@media (width <= 48rem) {
  .scp-summary-content {
    align-items: stretch;
    flex-direction: column;
  }
  .scp-summary-content :deep(.ant-btn) {
    width: 100%;
  }
}
</style>
