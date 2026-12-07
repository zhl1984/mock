<script setup lang="ts">
import { computed, h, onMounted, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { message, Modal } from "ant-design-vue";
import {
  ExclamationCircleOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { useRouter } from "vue-router";
import {
  deleteScenarioDesignApi,
  getScenarioDesignListApi,
  type ScenarioDesign,
} from "@/api/scenario-design";
import type { DmTableColumn } from "@/components/Table/types";

const { t } = useI18n();
const router = useRouter();
const keyword = ref("");
const scenarios = shallowRef<ScenarioDesign[]>([]);
const loading = ref(false);
const loadFailed = ref(false);
const filteredScenarios = computed(() => {
  const value = keyword.value.trim().toLowerCase();
  return scenarios.value.filter((scenario) =>
    [scenario.name, scenario.description]
      .join(" ")
      .toLowerCase()
      .includes(value),
  );
});
const statistics = computed(
  () =>
    [
      { key: "dataAssetCount", title: t("scenarioConfig.table.dataAssets") },
      {
        key: "projectCount",
        title: t("scenarioConfig.table.scenarioProjects"),
      },
      {
        key: "generationTaskCount",
        title: t("scenarioConfig.table.generationTasks"),
      },
    ] as const,
);
const columns = computed<DmTableColumn<ScenarioDesign>[]>(() => [
  {
    title: t("scenarioConfig.table.name"),
    dataIndex: "name",
    key: "name",
    width: 220,
  },
  ...statistics.value.map((item) => ({
    ...item,
    dataIndex: item.key,
    width: 130,
  })),
  {
    title: t("scenarioConfig.table.description"),
    dataIndex: "description",
    key: "description",
    ellipsis: true,
  },
  {
    title: t("scenarioConfig.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 180,
  },
]);

/** 加载独立的设计场景列表，失败时保留明确的重试入口。 */
async function loadScenarios(): Promise<void> {
  loading.value = true;
  loadFailed.value = false;
  try {
    scenarios.value = await getScenarioDesignListApi();
  } catch {
    loadFailed.value = true;
    message.error(t("scenarioConfig.feedback.listFailed"));
  } finally {
    loading.value = false;
  }
}

/** 新增场景使用主布局内的二级表单页。 */
function handleCreate(): void {
  void router.push({ name: "scenario-create" });
}

/** 查看进入场景工作台，保留列表和工作台的独立路由历史。 */
function handleOpenScenario(scenario: ScenarioDesign): void {
  void router.push({ name: "scenario-detail", params: { id: scenario.id } });
}

/** 用当前场景 ID 打开与新增页共用的表单。 */
function handleEditScenario(scenario: ScenarioDesign): void {
  void router.push({ name: "scenario-edit", params: { id: scenario.id } });
}

onMounted(loadScenarios);

/** 二次确认后删除设计场景，刷新列表以同步分页与搜索结果。 */
function handleDeleteScenario(scenario: ScenarioDesign): void {
  Modal.confirm({
    title: t("scenarioConfig.delete.title"),
    content: t("scenarioConfig.delete.confirm", { name: scenario.name }),
    icon: h(ExclamationCircleOutlined),
    okText: t("scenarioConfig.delete.actions.confirm"),
    cancelText: t("scenarioConfig.delete.actions.cancel"),
    okType: "danger",
    centered: true,
    async onOk() {
      try {
        await deleteScenarioDesignApi(scenario.id);
        await loadScenarios();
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
    <a-card class="scp-data management-list-card" :bordered="false">
      <DmAppTable
        row-key="id"
        :table-title="t('scenarioConfig.title')"
        :columns="columns"
        :data-source="filteredScenarios"
        :pagination-reset-key="keyword"
        :loading="loading"
        :scroll="{ x: 1180 }"
      >
        <template #titleTool>
          <a-input
            v-model:value="keyword"
            class="management-list-search"
            size="large"
            :placeholder="t('scenarioConfig.searchPlaceholder')"
            allow-clear
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
          <a-button type="primary" size="large" @click="handleCreate"
            ><template #icon><PlusOutlined /></template
            >{{ t("scenarioConfig.actions.create") }}</a-button
          >
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <strong class="scp-name">{{ record.name }}</strong>
          </template>
          <template v-else-if="column.key === 'actions'">
            <div class="table-actions">
              <a-button type="link" @click="handleOpenScenario(record)">
                {{ t("scenarioConfig.actions.view") }}
              </a-button>
              <a-button type="link" @click="handleEditScenario(record)">
                {{ t("scenarioConfig.actions.edit") }}
              </a-button>
              <a-button
                type="link"
                danger
                @click="handleDeleteScenario(record)"
              >
                {{ t("scenarioConfig.actions.delete") }}
              </a-button>
            </div>
          </template>
        </template>
        <template #emptyText>
          <a-result
            v-if="loadFailed"
            status="error"
            :title="t('scenarioConfig.feedback.listFailed')"
          >
            <template #extra
              ><a-button @click="loadScenarios">{{
                t("scenarioConfig.actions.retry")
              }}</a-button></template
            >
          </a-result>
          <a-empty v-else :description="t('scenarioConfig.empty.default')" />
        </template>
      </DmAppTable>
    </a-card>
  </main>
</template>

<style scoped lang="less">
.scenario-config-page {
  color: var(--dm-text);
}
.scp-data {
  height: 100%;
  background: var(--dm-bg-container);
}
.scp-data :deep(.ant-card-body) {
  height: 100%;
}
.scp-name {
  display: block;
  color: var(--dm-text);
}
</style>
