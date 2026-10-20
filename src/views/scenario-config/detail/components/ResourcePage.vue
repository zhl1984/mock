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
import { useResourcePresentation } from "../useResourcePresentation";
import ResourceDrawer from "./ResourceDrawer.vue";
import {
  getWorkbenchApi,
  createResourceApi,
  assignTaskApi,
  setAssignmentStrategyApi,
  executeResourceApi,
  useTemplateApi,
  textValue,
  type FormValues,
  type CreatableModule,
  type WorkbenchData,
} from "@/api/scenario-workbench";
import { shallowRef } from "vue";
import { useFormFields } from "../config";
import { metrics } from "@/api/scenario-workbench/metrics";

import { useText } from "../useText";
import MetricGrid from "./MetricGrid.vue";
import DemoForm from "./DemoForm.vue";
import ResourceCards from "./ResourceCards.vue";
import type { ResourceModule } from "@/api/scenario-workbench/types";
const props = defineProps<{
  module: ResourceModule;
  sceneId: number;
  seeded: boolean;
}>();
const { tr } = useText();
const route = useRoute(),
  router = useRouter();
const formOpen = ref(false),
  formKind = ref(""),
  drawer = ref("");
const selectedKey = ref(""),
  selectedDetails = ref<{ label: string; value: string }[]>([]);
const demo = shallowRef<WorkbenchData>({
  assets: [],
  models: [],
  workflows: [],
  evaluations: [],
  projects: [],
  tasks: [],
  assignmentTeam: "",
});
const loading = ref(false),
  failed = ref(false),
  submitting = ref(false);
const fields = useFormFields(() => demo.value.models);
const {
  meta,
  isCards,
  allRows,
  rows,
  statuses,
  categories,
  columns,
  tableData,
  cards,
  query,
  status,
  category,
  reset,
} = useResourcePresentation(props, demo);
const assignmentStrategy = computed(() => ({
  team: demo.value.assignmentTeam,
}));
// 分配时回显当前团队，避免打开确认框后丢失已有安排。
const initialFormValues = computed(() =>
  formKind.value === "strategy"
    ? assignmentStrategy.value
    : formKind.value === "assign"
      ? {
          assignee:
            demo.value.tasks.find((task) => task.key === selectedKey.value)
              ?.assignee ?? "",
        }
      : undefined,
);
const moduleMetrics = computed(() =>
  metrics[props.module].map((item) =>
    props.seeded ? item : { ...item, value: 0, detail: "empty" },
  ),
);
/** 加载隔离场景的资源；失败保留重试，禁止把请求失败显示为成功。 */
async function load(): Promise<void> {
  loading.value = true;
  failed.value = false;
  try {
    demo.value = await getWorkbenchApi(props.sceneId);
  } catch {
    failed.value = true;
    message.error(tr("operationFailed"));
  } finally {
    loading.value = false;
  }
}
watch(() => props.sceneId, load, { immediate: true });
const evaluationDatasets = computed(
  () =>
    fields.value.evaluations?.find((field) => field.key === "dataset")?.options,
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
/** 确认前端表单，只更改 demo，不进行外部写入。 */
async function submit(values: FormValues): Promise<void> {
  if (submitting.value) return;
  submitting.value = true;
  try {
    if (formKind.value === "assign")
      demo.value = await assignTaskApi(
        props.sceneId,
        selectedKey.value,
        textValue(values, "assignee"),
      );
    else if (formKind.value === "strategy")
      demo.value = await setAssignmentStrategyApi(
        props.sceneId,
        textValue(values, "team"),
      );
    else
      demo.value = await createResourceApi(
        props.sceneId,
        formKind.value as CreatableModule,
        values,
      );
    closeForm();
    message.success(tr("saved"));
  } catch {
    message.error(tr("operationFailed"));
  } finally {
    submitting.value = false;
  }
}
/** 展开本地详情或导航到源原型中已有的六节点编辑器。 */
function open(key: string): void {
  if (props.module === "workflows") {
    if (key === "wf-3d-detection") {
      void router.push({
        name: "scenario-workflow-builder",
        params: { id: props.sceneId },
      });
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
      label: key === "name" ? meta.value.list : key,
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
    centered: true,
    onOk: async () => {
      try {
        demo.value = await executeResourceApi(
          props.sceneId,
          props.module === "models" ? "models" : "workflows",
          key,
        );
        message.success(tr("simulate"));
      } catch {
        message.error(tr("operationFailed"));
        throw new Error("Execution failed");
      }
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
async function useTemplate(key: string): Promise<void> {
  try {
    demo.value = await useTemplateApi(props.sceneId, key);
    drawer.value = "";
    message.success(tr("templateUsed"));
  } catch {
    message.error(tr("operationFailed"));
  }
}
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
  <section class="workbench-resource-page flex-column gap-24">
    <h2 class="font-xl m-0">{{ tr(meta.overview) }}</h2>
    <a-card :bordered="false" :body-style="{ padding: '0 20px' }"
      ><MetricGrid :items="moduleMetrics"
    /></a-card>
    <a-card :bordered="false" class="wrp-module-list management-list-card">
      <a-result v-if="failed" status="error" :title="tr('operationFailed')"
        ><template #extra
          ><a-button @click="load">{{ tr("retryLoad") }}</a-button></template
        ></a-result
      >
      <a-spin v-else :spinning="loading">
        <header
          v-if="isCards"
          class="wrp-module-toolbar flex-between flex-wrap gap-24"
        >
          <div class="wrp-module-caption">
            <h2 class="font-xl">{{ tr(meta.list) }}</h2>
            <span class="font-xs">{{ rows.length }} {{ tr("count") }}</span>
          </div>
          <a-space :size="8" wrap>
            <a-input
              v-model:value="query"
              :placeholder="tr('search')"
              :aria-label="tr('search')"
              class="management-list-search wrp-search"
              size="large"
              allow-clear
              ><template #prefix><SearchOutlined /></template
            ></a-input>
            <a-select
              v-if="meta.category"
              v-model:value="category"
              class="wrp-filter"
              size="large"
              :aria-label="tr('allTypes')"
              :options="categories"
            />
            <a-select
              v-model:value="status"
              class="wrp-filter"
              size="large"
              :aria-label="tr('all')"
              :options="statuses"
            />
            <a-button
              v-if="query || status !== 'all' || category !== 'all'"
              @click="reset"
              >{{ tr("reset") }}</a-button
            >
            <a-tooltip :title="tr(meta.secondary)"
              ><a-button
                size="large"
                :aria-label="tr(meta.secondary)"
                @click="secondary"
                ><SettingOutlined
                  v-if="module !== 'workflows'" /><AppstoreOutlined
                  v-else /></a-button
            ></a-tooltip>
            <a-button
              v-if="meta.create"
              type="primary"
              size="large"
              @click="openForm"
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
        <!-- 字段管理在首次挂载时记录列配置，因此等待资源就绪再挂载表格。 -->
        <div v-else-if="!loading" class="wrp-module-table">
          <AppTable
            row-key="key"
            :columns="columns"
            :table-title="tr(meta.list)"
            :data-source="tableData"
            :loading="loading"
            :scroll="{ x: 1250 }"
            size="middle"
          >
            <template #titleTool>
              <a-input
                v-model:value="query"
                class="management-list-search wrp-search"
                size="large"
                :placeholder="tr('search')"
                allow-clear
                ><template #prefix><SearchOutlined /></template
              ></a-input>
              <a-button
                v-if="module !== 'projects'"
                size="large"
                @click="secondary"
                >{{ tr(meta.secondary) }}</a-button
              >
              <a-button
                v-if="meta.create"
                type="primary"
                size="large"
                @click="openForm"
                ><PlusOutlined />{{ tr(meta.create) }}</a-button
              >
            </template>
            <template #bodyCell="{ column, record }">
              <a-button
                v-if="column.key === 'name'"
                type="link"
                class="wrp-name-link"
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
      </a-spin>
    </a-card>
    <DemoForm
      :open="formOpen"
      :title="formTitle"
      :fields="activeFields"
      :busy="submitting"
      :initial-values="initialFormValues"
      @close="closeForm"
      @submit="submit"
    />
    <ResourceDrawer
      :drawer="drawer"
      :details="selectedDetails"
      :models="demo.models"
      :datasets="evaluationDatasets"
      @close="drawer = ''"
      @template="useTemplate"
      @deploy="action"
    />
  </section>
</template>
<style scoped>
.workbench-resource-page {
  min-width: 0;
}
.wrp-module-toolbar {
  margin-bottom: 20px;
}
.wrp-module-caption {
  display: flex;
  align-items: baseline;
  gap: 12px;
}
.wrp-module-caption h2 {
  margin: 0;
}
.wrp-module-caption span {
  color: var(--dm-text-3);
}
.wrp-filter {
  width: 140px;
}
.wrp-search {
  width: 240px;
  max-width: 100%;
}
.wrp-module-table {
  height: 520px;
  min-height: 360px;
  overflow: hidden;
}
.wrp-name-link {
  max-width: 100%;
  padding: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 600;
}
</style>
