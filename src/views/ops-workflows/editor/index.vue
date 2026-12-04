<script setup lang="ts">
import {
  computed,
  inject,
  onBeforeUnmount,
  reactive,
  ref,
  shallowRef,
  watch,
} from "vue";
import { message, type FormInstance } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import {
  getWorkflow,
  pilotWorkflowId,
  saveWorkflow,
  type WorkflowGraph,
  type PilotModel,
} from "@/api/ops-workflows";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { getSearchHistory, type SearchSnapshot } from "@/api/semantic-search";
import { useUserStore } from "@/stores/user";
import WorkflowCanvas from "./components/WorkflowCanvas.vue";
import WorkflowNodeConfigCanvas from "./components/WorkflowNodeConfigCanvas.vue";
import { removeLegacyNodes } from "./components/canvas-model";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
const id = computed(() =>
  typeof route.params.id === "string" ? route.params.id : undefined,
);
const formRef = ref<FormInstance>();
const form = reactive({ name: "", description: "" });
const graph = shallowRef<WorkflowGraph>({ nodes: [], links: [] });
const nodeConfigCanvas = ref<InstanceType<typeof WorkflowNodeConfigCanvas>>();
const useNodeConfigEditor = computed(
  () => !id.value || graph.value.editor === "node-config",
);
const pilotModels = shallowRef<PilotModel[]>();
const pilotScope = shallowRef<{
  sceneId: number;
  activeVersion: number | null;
}>();
const pilotRun = shallowRef<SearchSnapshot>();
const pilotRunState = ref<"loading" | "ready" | "failed">("ready");
const pilotUser = computed(() => userStore.user?.id);
const title = computed(() =>
  t(id.value ? "opsWorkflows.editTitle" : "opsWorkflows.createTitle"),
);
const originalCreator = ref("");
const loading = ref(false);
const saving = ref(false);
const loadError = ref("");
const rules = computed(() => ({
  name: [
    {
      required: true,
      whitespace: true,
      trigger: "blur" as const,
      message: t("opsWorkflows.requiredName"),
    },
  ],
}));
let version = 0;
let historyRequest = 0;

/** 历史仅取当前账号的真实试点任务，切换账号或路由时丢弃迟到响应。 */
async function loadPilotRun() {
  const request = ++historyRequest;
  pilotRun.value = undefined;
  const user = pilotUser.value;
  pilotRunState.value = "ready";
  const workflowId = id.value;
  if (!pilotScope.value || !workflowId || user == null) return;
  pilotRunState.value = "loading";
  try {
    const history = await getSearchHistory(String(user));
    if (request === historyRequest)
      pilotRun.value = history.find(
        ({ rerank }) =>
          rerank?.workflowVersionId &&
          (rerank.workflowId ?? pilotWorkflowId) === workflowId,
      );
  } catch {
    if (request === historyRequest) pilotRunState.value = "failed";
    return;
  }
  if (request === historyRequest) pilotRunState.value = "ready";
}

/** 同一组件可在新建和不同记录间复用，以序号丢弃上个路由的迟到响应。 */
async function load() {
  const current = ++version;
  const recordId = id.value;
  form.name = "";
  form.description = "";
  originalCreator.value = "";
  graph.value = recordId
    ? { nodes: [], links: [] }
    : { editor: "node-config", nodes: [], links: [] };
  pilotModels.value = undefined;
  pilotScope.value = undefined;
  formRef.value?.clearValidate();
  loadError.value = "";
  loading.value = Boolean(recordId);
  saving.value = false;
  if (!recordId) return;
  try {
    const record = await getWorkflow(recordId);
    if (current !== version) return;
    // 编辑链接可能在列表删除记录前已打开。
    if (!record) {
      loadError.value = t("opsWorkflows.missing");
      return;
    }
    form.name = record.name;
    form.description = record.description;
    originalCreator.value = record.creator;
    graph.value =
      record.graph.editor === "node-config"
        ? record.graph
        : removeLegacyNodes(record.graph);
    pilotModels.value = record.pilot?.models;
    if (record.pilot)
      pilotScope.value = {
        sceneId: record.pilot.sceneId,
        activeVersion: record.pilot.activeVersion,
      };
  } catch (cause) {
    if (current === version)
      loadError.value =
        (cause instanceof Error && cause.message) ||
        t("opsWorkflows.loadFailed");
  } finally {
    if (current === version) loading.value = false;
  }
}

/** 从直接访问的编辑链接也能返回工作流列表。 */
function handleBack() {
  void router.push({ name: "ops-workflows" });
}

/** 校验完成后一次性提交场景信息和画布，新建记录归属当前用户。 */
async function handleSave() {
  if (!formRef.value || saving.value || loading.value || loadError.value)
    return;
  const current = version;
  saving.value = true;
  try {
    // 表单校验错误由对应字段展示，API 写入失败保留当前草稿。
    try {
      await formRef.value.validate();
    } catch {
      return;
    }
    if (current !== version) return;
    const creator = id.value
      ? originalCreator.value
      : userStore.user?.userName?.trim() || userStore.user?.loginName?.trim();
    if (!id.value && !creator) {
      message.error(t("opsWorkflows.missingCreator"));
      return;
    }
    await saveWorkflow({
      id: id.value,
      name: form.name.trim(),
      description: form.description.trim(),
      creator: creator ?? "",
      graph: nodeConfigCanvas.value?.getGraph() ?? graph.value,
    });
    if (current === version) {
      message.success(t("opsWorkflows.saved"));
      handleBack();
    }
  } catch (cause) {
    if (current === version)
      message.error(
        (cause instanceof Error && cause.message) ||
          t("opsWorkflows.saveFailed"),
      );
  } finally {
    if (current === version) saving.value = false;
  }
}

watch(id, load, { immediate: true });
watch([pilotScope, pilotUser], loadPilotRun);
// 直接访问二级路由时也提供可返回的父级入口。
watch(
  () => route.fullPath,
  (path) => {
    setBreadcrumb?.(() => [
      {
        path: router.resolve({ name: "ops-workflows" }).path,
        title: t("opsWorkflows.title"),
      },
      { path, title: title.value },
    ]);
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  version++;
  historyRequest++;
});
</script>

<template>
  <DmAppFormPageShell class="ops-workflow-editor">
    <DmAppFormHeader :mode="id ? 'update' : 'create'">
      <template #title>{{ title }}</template>
    </DmAppFormHeader>
    <a-alert v-if="loadError" type="error" show-icon :message="loadError">
      <template #action
        ><a-button @click="load">{{
          t("common.mockReload")
        }}</a-button></template
      >
    </a-alert>
    <a-spin v-else-if="loading" />
    <template v-else>
      <a-form
        ref="formRef"
        class="app-form-page-form owe-fields"
        layout="vertical"
        :model="form"
        :rules="rules"
        :disabled="saving"
        @finish="handleSave"
      >
        <a-form-item name="name" :label="t('opsWorkflows.name')"
          ><a-input v-model:value="form.name"
        /></a-form-item>
        <a-form-item name="description" :label="t('opsWorkflows.description')"
          ><a-textarea v-model:value="form.description" :rows="1"
        /></a-form-item>
      </a-form>
      <div class="owe-canvas" :inert="saving">
        <WorkflowNodeConfigCanvas
          v-if="useNodeConfigEditor"
          :key="id"
          ref="nodeConfigCanvas"
          :graph="graph"
        />
        <WorkflowCanvas
          v-else
          :key="id"
          v-model:graph="graph"
          :pilot-models="pilotModels"
          :pilot-scope="pilotScope"
          :pilot-run="pilotRun"
          :pilot-run-state="pilotRunState"
          :show-pilot-flow="id === pilotWorkflowId"
          :resource-account="String(pilotUser ?? '')"
          :workflow-id="id"
          :workflow-name="form.name"
        />
      </div>
    </template>
    <template #actions>
      <a-button
        type="primary"
        :disabled="loading || !!loadError"
        :loading="saving"
        @click="handleSave"
        >{{ t("opsWorkflows.save") }}</a-button
      >
      <a-button :disabled="saving" @click="handleBack">{{
        t("opsWorkflows.back")
      }}</a-button>
    </template>
  </DmAppFormPageShell>
</template>

<style scoped>
.ops-workflow-editor :deep(.afh-icon) {
  display: none;
}

/* 编辑器按卡片实际剩余空间布局，表单换行或校验提示也不会把操作栏挤出视口。 */
.ops-workflow-editor :deep(.afp-body) {
  overflow: hidden;
}
.ops-workflow-editor :deep(.afp-card),
.ops-workflow-editor :deep(.afp-card > .ant-card-body) {
  height: 100%;
  min-height: 0;
}
.ops-workflow-editor :deep(.afp-card > .ant-card-body) {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}
.ops-workflow-editor .owe-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 0 16px;
  width: 100%;
  max-width: none;
}
.owe-fields :deep(.ant-form-item) {
  flex: 0 1 400px;
  min-width: 0;
}
.owe-canvas {
  flex: 1 1 0;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  border-radius: 8px;
}
</style>
