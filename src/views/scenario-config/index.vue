<script setup lang="ts">
import { computed, h, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { message, Modal } from "ant-design-vue";
import {
  ExclamationCircleFilled,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { deleteScenarioApi, type Scenario } from "@/api/scenario";
import { useScenarioStore } from "@/stores/scenario";
import type { DmTableColumn } from "@/components/Table/types";

const { t } = useI18n();
const store = useScenarioStore();
const router = useRouter();
const keyword = ref("");
const loadError = ref("");
const deletingId = ref<number | null>(null);
/**
 * 搜索只读取业务原始字段，不改变共享集合和后端查询。
 * 名称与描述分别匹配，避免跨字段拼接产生意外匹配。
 * filter 生成新数组，公共表格的本地排序不会污染缓存。
 */
const filteredScenarios = computed(() => {
  const value = keyword.value.trim().toLowerCase();
  return store.scenarios.filter(
    (item) =>
      !value ||
      [item.sceneName, item.description].some((text) =>
        text.toLowerCase().includes(value),
      ),
  );
});
const loading = computed(() => store.status === "loading");
// 保留失败状态，避免首次加载失败被误解成尚未创建场景。
const emptyDescription = computed(() =>
  t(
    loadError.value
      ? "scenarioConfig.empty.failed"
      : keyword.value.trim()
        ? "scenarioConfig.empty.search"
        : "scenarioConfig.empty.default",
  ),
);
// 列配置依赖当前语言，字段管理直接复用公共表格默认能力。
const columns = computed<DmTableColumn<Scenario>[]>(() => [
  {
    title: t("scenarioConfig.table.name"),
    dataIndex: "sceneName",
    key: "sceneName",
    width: 220,
    ellipsis: true,
  },
  // 直接展示后端统计，零值也属于有效数据；数量列表头和单元格右对齐。
  ...(
    [
      ["datasetCount", "assets"],
      ["projectCount", "projects"],
      ["taskCount", "tasks"],
    ] as const
  ).map(([key, title]) => ({
    title: t(`scenarioConfig.table.${title}`),
    dataIndex: key,
    key,
    width: 120,
    align: "left" as const,
    sorter: true,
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
    align: "left",
    fixed: "right",
    width: 140,
  },
]);

/**
 * 每次进入列表刷新一次全局缓存，失败不覆盖上一次有效数据。
 * 页面只消费 Store action，不直接发请求或维护第二份缓存。
 * 搜索和翻页不触发这个入口；进行中的刷新由 Store 复用。
 */
async function handleLoad(): Promise<void> {
  loadError.value = "";
  try {
    await store.refresh();
  } catch {
    // 错误已由请求层提示，页面只维护失败状态。
    loadError.value = t("scenarioConfig.feedback.loadFailed");
  }
}

/** 进入仅包含名称和描述的新增页。 */
function handleCreate(): void {
  void router.push({ name: "scenario-create" });
}

/** 使用当前记录的 ID 进入场景详情，URL 可直接刷新或分享。 */
function handleView(scenario: Scenario): void {
  void router.push({ name: "scenario-detail", params: { id: scenario.id } });
}

/** 默认场景不可删；加载或删除进行中锁定全部删除入口。 */
function isDeleteDisabled(scenario: Scenario): boolean {
  return scenario.defaultScene || deletingId.value !== null || loading.value;
}

/**
 * 二次确认删除，变更成功与缓存刷新失败分别处理。
 * 默认场景不进入确认；其余限制仍由后端判断，不根据项目统计推断权限。
 * 失败重新抛给确认弹窗，保留用户重试当前删除的机会。
 * 成功后仅重新加载列表，刷新失败不能重新执行删除。
 */
function handleDelete(scenario: Scenario): void {
  // 禁用态仍可能收到点击，默认场景不进入确认。
  if (isDeleteDisabled(scenario)) return;
  Modal.confirm({
    class: "app-delete-confirm",
    okButtonProps: { danger: true },
    okType: "primary",
    title: t("scenarioConfig.delete.title"),
    content: t("scenarioConfig.delete.confirm", { name: scenario.sceneName }),
    icon: h(ExclamationCircleFilled, {
      style: { color: "var(--dm-error)" },
    }),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    centered: true,
    /** 确认失败保留弹窗；成功后刷新失败只保留失败状态，不重复删除。 */
    async onOk() {
      // 防止确认按钮的重复事件同时发送删除。
      if (deletingId.value !== null) return;
      deletingId.value = scenario.id;
      try {
        await deleteScenarioApi(scenario.id);
      } finally {
        deletingId.value = null;
      }
      message.success(t("scenarioConfig.feedback.deleteSuccess"));
      try {
        await store.refresh();
        loadError.value = "";
      } catch {
        // 删除已成功，只保留列表刷新失败状态，不重复删除或报错。
        loadError.value = t("scenarioConfig.feedback.loadFailed");
      }
    },
  });
}
// 进入列表时刷新一次，失败状态集中在当前页面展示。
onMounted(handleLoad);
</script>

<template>
  <main class="scenario-config-page flex-column">
    <a-card class="scp-data flex-1" :bordered="false">
      <!-- client 模式由表格完成排序和分页，不连接后端查询事件。 -->
      <DmAppTable
        row-key="id"
        :table-title="t('scenarioConfig.title')"
        :columns="columns"
        :data-source="filteredScenarios"
        :loading="loading"
        :scroll="{ x: 1040 }"
      >
        <template #titleTool>
          <a-input
            v-model:value="keyword"
            class="scp-search"
            size="large"
            :placeholder="t('scenarioConfig.searchPlaceholder')"
            :aria-label="t('scenarioConfig.searchPlaceholder')"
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
          <template v-if="column.key === 'sceneName'">
            <!-- 单元格省略后，用原生 title 在悬停时展示完整场景名称。 -->
            <span class="scp-name font-bold" :title="record.sceneName">{{
              record.sceneName
            }}</span>
          </template>
          <template v-else-if="column.key === 'actions'">
            <div class="table-actions">
              <a-button type="link" @click="handleView(record)">{{
                t("scenarioConfig.actions.view")
              }}</a-button>
              <a-button
                type="link"
                danger
                :disabled="isDeleteDisabled(record)"
                @click="handleDelete(record)"
                >{{ t("scenarioConfig.actions.delete") }}</a-button
              >
            </div>
          </template>
        </template>
        <template #emptyText
          ><a-empty :description="emptyDescription"
        /></template>
      </DmAppTable>
    </a-card>
  </main>
</template>

<style scoped lang="less">
.scenario-config-page {
  height: 100%;
  min-height: 0;
  color: var(--dm-text);
}
.scp-data {
  min-height: 0;
  background: var(--dm-bg-container);
}
.scp-data :deep(.ant-card-body) {
  height: 100%;
  /* 内容区内边距与数据集列表卡片保持一致。 */
  padding: 20px;
}
/* 搜索框宽度与数据集列表一致，窄于容器时随容器收缩。 */
.scp-search {
  width: min(240px, 100%);
  max-width: 400px;
}
/* 名称限制在列宽内省略，完整内容由 title 提供。 */
.scp-name {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
