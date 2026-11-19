<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { theme } from "ant-design-vue";
import {
  AppstoreFilled,
  CheckCircleFilled,
  DatabaseFilled,
  RobotFilled,
  ThunderboltFilled,
  SearchOutlined,
} from "@ant-design/icons-vue";
import DmTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import { formatThousands } from "@/utils/format";
import {
  scenarioTasksMock,
  scenarioTaskMetricsMock,
  type ScenarioTaskMock,
} from "../mock";
const { t } = useI18n();
const { token } = theme.useToken();
const search = ref("");
const selectedTask = ref<ScenarioTaskMock | null>(null);
/** 打开当前静态记录，避免演示 ID 进入真实任务接口。 */
function handleViewTask(task: ScenarioTaskMock): void {
  selectedTask.value = task;
}
/** 关闭详情仅清除所选记录，保留列表查询状态。 */
function handleCloseTask(): void {
  selectedTask.value = null;
}
// 描述字段按设计稿顺序展示，数值 0 原样保留。
const detailFields = computed(() => {
  const task = selectedTask.value;
  // 未选中任务时不渲染描述列表。
  if (!task) return [];
  return [
    { key: "listTitle", value: task.name },
    { key: "type", value: t(`scenarioDetail.tasksPage.types.${task.type}`) },
    { key: "project", value: task.project },
    { key: "operator", value: task.operator },
    { key: "samples", value: task.samples },
    { key: "progress", value: task.progress },
    {
      key: "status",
      value: t(`scenarioDetail.tasksPage.statuses.${task.status}`),
    },
    { key: "deadline", value: task.deadline },
    { key: "createdAt", value: task.createdAt },
  ];
});
// 五项指标保持截图顺序，千分位使用项目已有格式化工具。
const metricIcons = {
  total: DatabaseFilled,
  pending: AppstoreFilled,
  running: ThunderboltFilled,
  completed: RobotFilled,
  risk: CheckCircleFilled,
};
const metrics = computed(() =>
  (Object.keys(metricIcons) as Array<keyof typeof metricIcons>).map((key) => ({
    key,
    label: t(`scenarioDetail.tasksPage.metrics.${key}`),
    value: formatThousands(scenarioTaskMetricsMock[key], 0),
    icon: metricIcons[key],
    unit: undefined,
  })),
);
// 筛选使用原始编码，标签与搜索使用翻译文案。
const statusColors = {
  pending: "default",
  running: "processing",
  completed: "success",
};
const statusOptions = computed(() =>
  Object.keys(statusColors).map((value) => ({
    value,
    label: t(`scenarioDetail.tasksPage.statuses.${value}`),
  })),
);
const typeOptions = computed(() =>
  ["annotation", "review"].map((value) => ({
    value,
    label: t(`scenarioDetail.tasksPage.types.${value}`),
  })),
);
/** 外部搜索匹配任务、类型及所属项目；内部筛选与分页由 DmTable 接续处理。 */
const tableData = computed(() => {
  const keyword = search.value.trim().toLocaleLowerCase();
  return scenarioTasksMock
    .map((task) => ({
      ...task,
      typeDisplay: t(`scenarioDetail.tasksPage.types.${task.type}`),
      statusDisplay: t(`scenarioDetail.tasksPage.statuses.${task.status}`),
      statusColor: statusColors[task.status],
      progressColor:
        task.progress === 100
          ? token.value.colorSuccess
          : token.value.colorPrimary,
    }))
    .filter((task) =>
      [task.name, task.typeDisplay, task.project].some((value) =>
        value.toLocaleLowerCase().includes(keyword),
      ),
    );
});
// 均分列宽沿用 DmTable 默认设置，两个数值列按原始数字排序。
const columns = computed<DmTableColumn<ScenarioTaskMock>[]>(() => [
  {
    title: t("scenarioDetail.tasksPage.name"),
    key: "name",
    dataIndex: "name",
    className: "font-bold",
    ellipsis: true,
  },
  {
    title: t("scenarioDetail.tasksPage.type"),
    key: "type",
    dataIndex: "type",
    dmFilter: { type: "enum", options: typeOptions.value },
  },
  {
    title: t("scenarioDetail.tasksPage.project"),
    key: "project",
    dataIndex: "project",
    ellipsis: true,
  },
  {
    title: t("scenarioDetail.tasksPage.operator"),
    key: "operator",
    dataIndex: "operator",
  },
  {
    title: t("scenarioDetail.tasksPage.samples"),
    key: "samples",
    dataIndex: "samples",
    sorter: true,
  },
  {
    title: t("scenarioDetail.tasksPage.progress"),
    key: "progress",
    dataIndex: "progress",
    sorter: true,
  },
  {
    title: t("scenarioDetail.tasksPage.status"),
    key: "status",
    dataIndex: "status",
    dmFilter: { type: "enum", options: statusOptions.value },
  },
]);
// 静态列表使用前端分页，搜索变化时由公共表格自动回到第一页。
const pagination = { defaultPageSize: 20, showSizeChanger: true };
</script>

<template>
  <section class="scenario-tasks">
    <h2 class="font-xl font-bold m-0 m-b-24">
      {{ t("scenarioDetail.tasksPage.overviewTitle") }}
    </h2>
    <a-card
      class="st-overview"
      :bordered="false"
      :style="{ boxShadow: token.boxShadowTertiary }"
    >
      <div class="st-metrics">
        <div
          v-for="metric in metrics"
          :key="metric.key"
          class="st-metric flex-center gap-16"
        >
          <span class="st-metric-icon flex-center font-xl" aria-hidden="true"
            ><component :is="metric.icon"
          /></span>
          <div class="st-metric-copy">
            <div class="st-metric-label font-xs m-b-4">{{ metric.label }}</div>
            <div class="st-metric-value-row items-end gap-4">
              <span class="st-metric-value font-xxl">{{ metric.value }}</span>
              <span v-if="metric.unit" class="st-metric-unit font-xs">{{
                metric.unit
              }}</span>
            </div>
          </div>
        </div>
      </div>
    </a-card>

    <section
      class="st-list-section"
      :style="{ boxShadow: token.boxShadowTertiary }"
    >
      <DmTable
        row-key="id"
        :table-title="t('scenarioDetail.tasksPage.listTitle')"
        :columns="columns"
        :data-source="tableData"
        mode="client"
        :scroll="{ x: 1400 }"
        :pagination="pagination"
      >
        <template #titleTool>
          <a-input
            v-model:value="search"
            class="st-search"
            size="large"
            allow-clear
            :placeholder="t('scenarioDetail.tasksPage.searchPlaceholder')"
            :aria-label="t('scenarioDetail.tasksPage.searchPlaceholder')"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
        </template>
        <template #emptyText
          ><a-empty :description="t('scenarioDetail.tasksPage.empty')"
        /></template>
        <template #bodyCell="{ column, record }">
          <a-button
            v-if="column.key === 'name'"
            type="link"
            class="st-name font-bold"
            :title="record.name"
            @click="handleViewTask(record)"
            ><span class="st-name-text">{{ record.name }}</span></a-button
          >
          <span v-else-if="column.key === 'type'">{{
            record.typeDisplay
          }}</span>
          <div
            v-else-if="column.key === 'progress'"
            class="st-progress items-center gap-8"
          >
            <a-progress
              :percent="record.progress"
              :show-info="false"
              :stroke-color="record.progressColor"
              size="small"
            />
            <span
              class="st-percent font-xs"
              :style="
                record.progress === 100
                  ? { color: record.progressColor }
                  : undefined
              "
              >{{ record.progress }}%</span
            >
          </div>
          <a-tag
            v-else-if="column.key === 'status'"
            :color="record.statusColor"
            >{{ record.statusDisplay }}</a-tag
          >
        </template>
      </DmTable>
    </section>
    <a-drawer
      :open="selectedTask !== null"
      :title="t('scenarioDetail.tasksPage.detailTitle')"
      placement="right"
      width="min(520px, 100vw)"
      :body-style="{ padding: '24px' }"
      @close="handleCloseTask"
    >
      <a-descriptions
        v-if="selectedTask"
        class="st-detail-fields"
        bordered
        :column="1"
      >
        <a-descriptions-item
          v-for="field in detailFields"
          :key="field.key"
          :label="t(`scenarioDetail.tasksPage.${field.key}`)"
          >{{ field.value }}</a-descriptions-item
        >
      </a-descriptions>
    </a-drawer>
  </section>
</template>

<style scoped lang="less">
/* 列表固定可用高度，表头与分页由 DmTable 固定，表体内部滚动。 */
.scenario-tasks {
  min-width: 0;
}
.st-overview,
.st-list-section {
  background: var(--dm-bg-container);
}
.st-overview :deep(.ant-card-body) {
  padding: 20px;
}
.st-metrics {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: center;
  min-height: 96px;
}
.st-metric {
  min-width: 0;
  min-height: 56px;
}
.st-metric + .st-metric {
  border-left: 1px solid var(--dm-border-2);
}
.st-metric-icon {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 7px solid var(--dm-bg-layout);
  border-radius: 50%;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.st-metric-copy {
  min-width: 0;
}
.st-metric-label {
  color: var(--dm-text);
}
.st-metric-value-row {
  display: flex;
}
.st-metric-value {
  line-height: 1;
  font-weight: 400;
}
.st-metric-unit {
  padding-bottom: 1px;
  color: var(--dm-text-3);
  line-height: 1;
  font-weight: 600;
}
.st-list-section {
  margin-top: 24px;
  padding: 20px;
  border-radius: 8px;
}

.st-list-section {
  height: max(460px, calc(100vh - 380px));
}
.st-search {
  width: 240px;
  height: 40px;
}
.st-name {
  max-width: 100%;
  height: auto;
  padding: 0;
  overflow: hidden;
  text-align: left;
}
/* 省略号作用于按钮内的文字节点，避免 flex 按钮只裁切文字。 */
.st-name-text {
  display: block;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
/* 与数据资产详情保持同样的标签宽度和长文本换行规则。 */
.st-detail-fields :deep(.ant-descriptions-view table) {
  table-layout: fixed;
}
.st-detail-fields :deep(.ant-descriptions-item-label) {
  width: 120px;
}
.st-detail-fields :deep(.ant-descriptions-item-content) {
  overflow-wrap: anywhere;
}
/* 百分比单独展示，完成状态仍使用数值而非勾选图标。 */
.st-progress {
  display: flex;
}
.st-progress :deep(.ant-progress) {
  flex: 1;
  min-width: 0;
  margin: 0;
}
.st-percent {
  min-width: 34px;
  white-space: nowrap;
}
/* 窄屏指标换行，表格继续使用横向滚动而不挤压字段。 */
@media (max-width: 900px) {
  .st-metrics {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px 0;
  }
  .st-metric:nth-child(4) {
    border-left: none;
  }
}
@media (max-width: 600px) {
  .st-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .st-metric:nth-child(3),
  .st-metric:nth-child(5) {
    border-left: none;
  }
  .st-metric:nth-child(4) {
    border-left: 1px solid var(--dm-border-2);
  }
  .st-search {
    width: 180px;
  }
  .st-list-section {
    padding: 12px;
  }
  .st-list-section :deep(.dm-table__header) {
    flex-wrap: wrap;
  }
}
</style>
