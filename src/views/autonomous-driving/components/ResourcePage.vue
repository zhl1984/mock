<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { message, Modal } from "ant-design-vue";
import {
  SearchOutlined,
  PlusOutlined,
  SettingOutlined,
  CloudUploadOutlined,
  AppstoreOutlined,
} from "@ant-design/icons-vue";
import AppTable from "@/components/Table/index.vue";
import {
  demo,
  assignmentStrategy,
  createDemo,
  matches,
  textValue,
  type FormValues,
} from "../store";
import {
  moduleTitles,
  tableFields,
  statusColors,
  options,
  useFormFields,
} from "../config";
import { metrics } from "../metrics";
import { productionSolutions } from "../mock";
import { basePath } from "../navigation";
import { useText } from "../useText";
import MetricGrid from "./MetricGrid.vue";
import DemoForm from "./DemoForm.vue";
import ResourceCards from "./ResourceCards.vue";
import type { CardItem } from "./ResourceCards.vue";
import type { ResourceModule } from "../types";
const props = defineProps<{ module: ResourceModule }>();
const { tr } = useText();
const route = useRoute(),
  router = useRouter();
const query = ref(""),
  status = ref("all"),
  category = ref("all");
const formOpen = ref(false),
  formKind = ref(""),
  drawer = ref("");
const selectedKey = ref(""),
  selectedDetails = ref<{ label: string; value: string }[]>([]);
const fields = useFormFields();
// 关闭抽屉时不请求空的翻译键；标题由已知的抽屉状态决定。
const drawerTitle = computed(() =>
  drawer.value
    ? tr(
        drawer.value === "details"
          ? "view"
          : drawer.value === "templates"
            ? "templateTitle"
            : drawer.value,
      )
    : undefined,
);
const evaluationDatasets = computed(
  () =>
    fields.value.evaluations?.find((field) => field.key === "dataset")?.options,
);

const meta = computed(() => moduleTitles[props.module]);
const isCards = computed(() =>
  ["assets", "models", "workflows"].includes(props.module),
);
const allRows = computed(() => demo[props.module]);
// 从实体原值过滤，状态翻译仅用于显示，避免中文筛选值污染业务状态。
const rows = computed(() =>
  allRows.value.filter(
    (row) =>
      matches(row, query.value) &&
      (status.value === "all" || row.status === status.value) &&
      (category.value === "all" || categoryValue(row).includes(category.value)),
  ),
);
const statuses = computed(() => [
  { value: "all", label: tr("all") },
  ...Array.from(new Set(allRows.value.map((row) => row.status))).map(
    (value) => ({ value, label: tr(value) }),
  ),
]);
const categories = computed(() => [
  { value: "all", label: tr("allTypes") },
  ...options(
    props.module === "assets"
      ? ["Camera", "LiDAR", "Radar", "IMU"]
      : Array.from(new Set(allRows.value.map(categoryValue))),
  ),
]);
const titles = computed<Record<string, string>>(() => ({
  name: meta.value.list,
  ...Object.fromEntries(
    (tableFields[props.module] ?? []).map((key) => [key, key]),
  ),
}));
const columns = computed(() => [
  ...(tableFields[props.module] ?? []).map((key) => ({
    title: tr(key === "name" ? meta.value.list : key),
    dataIndex: key,
    key,
    width:
      key === "name"
        ? 300
        : ["workflow", "project", "model", "dataset", "solution"].includes(key)
          ? 220
          : 130,
    ellipsis: true,
    fixed: key === "name" ? ("left" as const) : undefined,
    sorter: key === "progress" || key === "quantity" || key === "quality",
  })),
  {
    title: tr("action"),
    key: "action",
    width: props.module === "tasks" ? 160 : 100,
    fixed: "right" as const,
    className: "table-actions-cell",
  },
]);
const tableData = computed(() =>
  rows.value.map((row) => ({
    ...row,
    statusDisplay: tr(row.status),
    statusColor: statusColors[row.status],
  })),
);
const formTitle = computed(() =>
  tr(
    formKind.value === "assign"
      ? "assign"
      : formKind.value === "strategy"
        ? "strategy"
        : meta.value.create || "confirm",
  ),
);
const activeFields = computed(() => fields.value[formKind.value] ?? []);
const cards = computed<CardItem[]>(() => {
  // 仅对当前类型读取其字段，其他实体不靠类型断言猜字段。
  if (props.module === "assets")
    return demo.assets
      .filter((row) => rows.value.some((r) => r.key === row.key))
      .map((row) => ({
        key: row.key,
        name: row.name,
        description: row.description,
        stats: [
          { label: "storage", value: row.storage },
          { label: "sampleCount", value: row.sampleCount.toLocaleString() },
          { label: "completeness", value: `${row.completeness}%` },
        ],
      }));
  if (props.module === "models")
    return demo.models
      .filter((row) => rows.value.some((r) => r.key === row.key))
      .map((row) => ({
        key: row.key,
        name: row.name,
        description: `${row.task} · ${row.relatedWorkflow}`,
        stats: [
          { label: "modelMetric", value: row.metric },
          { label: "currentVersion", value: row.version },
          { label: "deployment", value: row.deployment },
        ],
      }));
  return demo.workflows
    .filter((row) => rows.value.some((r) => r.key === row.key))
    .map((row) => ({
      key: row.key,
      name: row.name,
      description: row.description,
      stats: [
        { label: "nodes", value: row.nodes.length },
        { label: "successRate", value: `${row.successRate}%` },
        { label: "usageCount", value: row.usageCount },
      ],
    }));
});
/** 按模块读取过滤字段，缺省返回空字符串。 */
function categoryValue(row: object): string {
  const key = meta.value.category;
  return key && key in row ? String(Reflect.get(row, key)) : "";
}
/** 总览快捷入口用 query 打开表单，关闭时移除标记以免刷新重开。 */
function openForm(): void {
  if (props.module === "workflows") {
    drawer.value = "templates";
    return;
  }
  formKind.value = props.module;
  formOpen.value = true;
}
/** 保留浏览器路由历史，清理一次性对话框标志。 */
function closeForm(): void {
  formOpen.value = false;
  if (route.query.create || route.query.import)
    void router.replace({ path: route.path, query: {} });
}
/** 搜索和筛选重置为全部样例，分页由 Table 数据变化复位。 */
function reset(): void {
  query.value = "";
  status.value = "all";
  category.value = "all";
}
/** 确认前端表单，只更改 demo，不进行外部写入。 */
function submit(values: FormValues): void {
  if (formKind.value === "assign") {
    const task = demo.tasks.find((row) => row.key === selectedKey.value);
    if (task) task.assignee = textValue(values, "assignee");
  } else if (formKind.value === "strategy") {
    assignmentStrategy.team = textValue(values, "team");
    // 演示策略只应用于尚未分配的任务，保留已有人员安排。
    for (const task of demo.tasks) {
      if (task.assignee === "待分配" || task.assignee === "—")
        task.assignee = textValue(values, "team");
    }
  } else createDemo(formKind.value, values);
  closeForm();
  message.success(tr("saved"));
}
/** 展开本地详情或导航到源原型中已有的六节点编辑器。 */
function open(key: string): void {
  if (props.module === "workflows") {
    if (key === "wf-3d-detection") {
      void router.push(`${basePath}/workflows/3d-detection-production`);
      return;
    }
    message.info(tr("unsupportedFlow"));
  }
  const row = allRows.value.find((row) => row.key === key);
  if (!row) return;
  selectedKey.value = key;
  selectedDetails.value = Object.entries(row)
    .filter(([key]) => !["key", "productionVersion"].includes(key))
    .map(([key, value]) => ({
      label: titles.value[key] ?? key,
      value: key === "status" ? tr(String(value)) : String(value),
    }));
  drawer.value = "details";
}
/** 运行/部署均有确认，并在反馈中明确演示边界。 */
function action(key: string): void {
  Modal.confirm({
    title: tr(props.module === "models" ? "deployConfirm" : "runConfirm"),
    content: tr("localHint"),
    okText: tr("confirm"),
    cancelText: tr("cancel"),
    onOk: () => {
      if (props.module === "models") {
        const model = demo.models.find((row) => row.key === key);
        if (model) {
          model.deployment = "灰度验证";
          model.status = "validating";
        }
      } else {
        const flow = demo.workflows.find((row) => row.key === key);
        if (flow) flow.status = "running";
      }
      message.success(tr("simulate"));
    },
  });
}
/** 分配目标保留记录 ID，提交后只更新该行。 */
function assign(key: string): void {
  selectedKey.value = key;
  formKind.value = "assign";
  formOpen.value = true;
}
/** 工具栏附加操作使用抽屉或表单，不以无反馈图标占位。 */
function secondary(): void {
  if (props.module === "assets") {
    openForm();
    return;
  }
  if (props.module === "tasks") {
    formKind.value = "strategy";
    formOpen.value = true;
    return;
  }
  drawer.value =
    props.module === "workflows"
      ? "templates"
      : props.module === "models"
        ? "deployments"
        : props.module === "projects"
          ? "columns"
          : "datasets";
}
/** 复制模板生成可见草稿；标准 3D 模板可进一步打开编辑器。 */
function useTemplate(key: string): void {
  const template = productionSolutions.find((row) => row.key === key);
  if (!template) return;
  demo.workflows.unshift({
    key: crypto.randomUUID(),
    name: template.name,
    description: template.description,
    nodes: [...template.nodes],
    version: "v0.1",
    usageCount: 0,
    type: template.subtitle,
    project: "—",
    lastRun: "—",
    status: "warning",
    successRate: 0,
    updatedAt: new Date().toLocaleString(),
  });
  drawer.value = "";
  message.success(tr("templateUsed"));
}
const hiddenColumns = ref<string[]>([]);
const columnOptions = computed(() =>
  options(tableFields[props.module] ?? []).map((option) => ({
    ...option,
    label: tr(option.value),
  })),
);
const visibleColumns = computed(() =>
  columns.value.filter((column) => !hiddenColumns.value.includes(column.key)),
);
// 通过组件的显式 query 支持首页导入/创建以及模板入口。
watch(
  () => route.fullPath,
  () => {
    if (route.query.import === "1" || route.query.create === "1") openForm();
    if (route.query.templates === "1") drawer.value = "templates";
  },
  { immediate: true },
);
</script>
<template>
  <section>
    <h2 class="font-xl module-title">{{ tr(meta.overview) }}</h2>
    <a-card :bordered="false" :body-style="{ padding: '0 6px' }"
      ><MetricGrid :items="metrics[module]"
    /></a-card>
    <section class="module-list">
      <header class="module-toolbar">
        <div class="module-caption">
          <h2 class="font-xl">{{ tr(meta.list) }}</h2>
          <span class="font-xs">{{ rows.length }} {{ tr("count") }}</span>
        </div>
        <a-space :size="8" wrap>
          <a-input
            v-model:value="query"
            :placeholder="tr('search')"
            :aria-label="tr('search')"
            class="search"
            allow-clear
            ><template #prefix><SearchOutlined /></template
          ></a-input>
          <a-select
            v-if="meta.category"
            v-model:value="category"
            class="filter"
            :aria-label="tr('allTypes')"
            :options="categories"
          />
          <a-select
            v-model:value="status"
            class="filter"
            :aria-label="tr('all')"
            :options="statuses"
          />
          <a-button
            v-if="query || status !== 'all' || category !== 'all'"
            @click="reset"
            >{{ tr("reset") }}</a-button
          >
          <a-tooltip :title="tr(meta.secondary)"
            ><a-button :aria-label="tr(meta.secondary)" @click="secondary"
              ><SettingOutlined
                v-if="module !== 'workflows'" /><AppstoreOutlined
                v-else /></a-button
          ></a-tooltip>
          <a-button v-if="meta.create" type="primary" @click="openForm"
            ><CloudUploadOutlined
              v-if="module === 'assets' || module === 'models'"
            /><PlusOutlined v-else />{{ tr(meta.create) }}</a-button
          >
        </a-space>
      </header>
      <ResourceCards
        v-if="isCards"
        :kind="module"
        :items="cards"
        @open="open"
        @action="action"
      />
      <div v-else class="module-table">
        <AppTable
          row-key="key"
          :columns="visibleColumns"
          :data-source="tableData"
          :column-manager="false"
          :scroll="{ x: 1250 }"
          size="middle"
        >
          <template #bodyCell="{ column, record }">
            <a-button
              v-if="column.key === 'name'"
              type="link"
              class="name-link"
              @click="open(record.key)"
              >{{ record.name }}</a-button
            >
            <a-tag
              v-else-if="column.key === 'status'"
              :color="record.statusColor"
              >{{ record.statusDisplay }}</a-tag
            >
            <a-progress
              v-else-if="column.key === 'progress'"
              :percent="record.progress"
              size="small"
            />
            <div v-else-if="column.key === 'action'" class="table-actions">
              <a-button @click="open(record.key)">{{ tr("view") }}</a-button
              ><a-button
                v-if="module === 'tasks'"
                @click="assign(record.key)"
                >{{ tr("assign") }}</a-button
              >
            </div>
          </template>
        </AppTable>
      </div>
    </section>
    <DemoForm
      :open="formOpen"
      :title="formTitle"
      :fields="activeFields"
      :initial-values="formKind === 'strategy' ? assignmentStrategy : undefined"
      @close="closeForm"
      @submit="submit"
    />
    <a-drawer
      :open="!!drawer"
      :width="drawer === 'templates' ? 650 : 520"
      :title="drawerTitle"
      @close="drawer = ''"
    >
      <template v-if="drawer === 'details'"
        ><a-descriptions :column="1" bordered
          ><a-descriptions-item
            v-for="item in selectedDetails"
            :key="item.label"
            :label="tr(item.label)"
            >{{ item.value }}</a-descriptions-item
          ></a-descriptions
        ></template
      >
      <template v-else-if="drawer === 'templates'"
        ><p>{{ tr("templateIntro") }}</p>
        <a-card
          v-for="solution in productionSolutions"
          :key="solution.key"
          class="drawer-card"
          ><a-tag color="blue">{{ tr(solution.status) }}</a-tag>
          <h3>{{ solution.name }}</h3>
          <p>{{ solution.description }}</p>
          <p>{{ solution.nodes.join(" → ") }}</p>
          <a-button type="primary" @click="useTemplate(solution.key)">{{
            tr("useTemplate")
          }}</a-button></a-card
        ></template
      >
      <template v-else-if="drawer === 'deployments'"
        ><p>{{ tr("localHint") }}</p>
        <a-card
          v-for="model in demo.models"
          :key="model.key"
          class="drawer-card"
          ><strong>{{ model.name }}</strong>
          <p>{{ model.version }} · {{ model.deployment }}</p>
          <a-button @click="action(model.key)">{{
            tr("deploy")
          }}</a-button></a-card
        ></template
      >
      <a-checkbox-group
        v-else-if="drawer === 'columns'"
        v-model:value="hiddenColumns"
        :options="columnOptions"
      />
      <p v-if="drawer === 'columns'" class="font-xs">
        {{ tr("hiddenColumns") }}
      </p>
      <a-list v-if="drawer === 'datasets'" :data-source="evaluationDatasets"
        ><template #renderItem="{ item }"
          ><a-list-item>{{ item.label }}</a-list-item></template
        ></a-list
      >
    </a-drawer>
  </section>
</template>
<style scoped>
.module-title {
  margin: 24px 0 16px;
}
.module-list {
  margin-top: 32px;
}
.module-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}
.module-caption {
  display: flex;
  align-items: baseline;
  gap: 12px;
}
.module-caption h2 {
  margin: 0;
}
.module-caption span {
  color: var(--dm-text-3);
}
.search {
  width: 260px;
}
.filter {
  width: 140px;
}
.module-table {
  height: 480px;
  background: var(--dm-bg-container);
  border-radius: 5px;
  overflow: hidden;
}
.name-link {
  max-width: 100%;
  padding: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 600;
}
.drawer-card {
  margin-bottom: 16px;
}
</style>
