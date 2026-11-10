<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { message } from "ant-design-vue";
import {
  PlusOutlined,
  DeleteOutlined,
  ApiOutlined,
} from "@ant-design/icons-vue";
import {
  saveSettings,
  testVectorConnection,
  testStorageConnection,
  testGenerationConnection,
  testMultimodalConnection,
  defaultMultimodalSettings,
  defaultGenerationSettings,
  defaultRerankerSettings,
  testRerankerConnection,
  type ConnectionTest,
  type SearchSettings,
} from "@/api/semantic-search";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useUserStore } from "@/stores/user";
import { useSearchText } from "@/views/semantic-search/useText";
import ScenePromptEditor from "./components/ScenePromptEditor.vue";
import { validateScenePrompts } from "@/api/semantic-search/scene-prompts";
const { tr } = useSearchText();
const store = useSemanticSearchStore();
const user = useUserStore();
const form = ref<SearchSettings>();
const scenePrompts = computed({
  get: () => form.value?.multimodal?.scenePrompts ?? {},
  set: (value: Record<string, string>) => {
    if (form.value?.multimodal) form.value.multimodal.scenePrompts = value;
  },
});
const saving = ref(false);
const error = ref(false);
// 本地与菜单共用运维授权，远端仍严格使用R0角色设置。
const permissions = computed(() =>
  user.menus.flatMap((group) =>
    group.children.map((node) => node.permissionKey),
  ),
);
const admin = computed(
  () =>
    user.user?.roleCode === "R0" ||
    (import.meta.env.DEV && permissions.value.includes("search-settings")),
);
/** 只复制配置草稿，不让输入直接修改共享集合。 */
async function load() {
  try {
    await store.refresh();
    form.value = structuredClone(store.state!.settings);
    // 旧配置补齐独立模型草稿；重排默认关闭，保存时再一并提交。
    form.value.multimodal ??= { ...defaultMultimodalSettings };
    form.value.generation ??= { ...defaultGenerationSettings };
    form.value.reranker ??= { ...defaultRerankerSettings };
    form.value.reranker.threshold ??= 0.5;
    error.value = false;
  } catch {
    error.value = true;
  }
}
/** 仅管理员能保存；失败保留全部表单输入。 */
async function save() {
  if (!form.value || saving.value) return;
  if (
    !form.value.endpoint.trim() ||
    form.value.connections.some((item) => item.enabled && !item.endpoint.trim())
  ) {
    message.warning(tr("endpointRequired"));
    return;
  }
  // 关闭生成服务允许保留空草稿；开启时地址和模型必须完整。
  if (
    form.value.generation?.enabled &&
    (!form.value.generation.endpoint.trim() ||
      !form.value.generation.model.trim())
  ) {
    message.warning(tr("generationRequired"));
    return;
  }
  // 服务启用时才要求完整配置，关闭允许保留未完成草稿。
  if (
    form.value.reranker?.enabled &&
    (!form.value.reranker.endpoint.trim() || !form.value.reranker.model.trim())
  ) {
    message.warning(tr("rerankerRequired"));
    return;
  }
  // 新模型配置独立保存，禁用时可保留空草稿。
  if (
    form.value.multimodal?.enabled &&
    (!form.value.multimodal.endpoint.trim() ||
      !form.value.multimodal.model.trim())
  ) {
    message.warning(tr("multimodalRequired"));
    return;
  }
  // 关闭模型不清除提示词；所有场景草稿都要校验，避免切换后遗漏空内容。
  if (
    form.value.multimodal?.scenePrompts !== undefined &&
    !validateScenePrompts(form.value.multimodal.scenePrompts)
  ) {
    message.warning(tr("scenePromptInvalid"));
    return;
  }
  // 默认值为必填项，启用或关闭均不允许空值。
  const threshold = form.value.reranker?.threshold;
  if (
    threshold == null ||
    !Number.isFinite(threshold) ||
    threshold < 0 ||
    threshold > 1
  ) {
    message.warning(tr("rerankerThresholdInvalid"));
    return;
  }
  saving.value = true;
  try {
    await saveSettings(
      user.user?.roleCode ?? "",
      form.value,
      permissions.value,
    );
    await store.refresh();
    message.success(tr("saved"));
  } catch (cause) {
    message.error(cause instanceof Error ? cause.message : tr("failed"));
  } finally {
    saving.value = false;
  }
}
/** 连接条目新增到表单，真实凭据不在本轮设计中输入或保存。 */
function addConnection() {
  if (!form.value) return;
  form.value.connections = [
    ...form.value.connections,
    {
      id: `connection-${Date.now()}`,
      name: "",
      endpoint: "",
      bucket: "",
      prefix: "",
      enabled: true,
    },
  ];
}
/** 删除尚未保存的连接配置，仅点击保存才更新文件。 */
function removeConnection(id: string) {
  if (form.value)
    form.value.connections = form.value.connections.filter((c) => c.id !== id);
}
const tests = shallowRef<Record<string, { ok: boolean; text: string }>>({});
const testing = ref<string>();
let modelRevision = 0;
// 即使参数修改后恢复原值，旧请求也不再代表当前草稿。
watch(
  () =>
    JSON.stringify([
      form.value?.generation,
      form.value?.reranker,
      form.value?.multimodal,
    ]),
  () => modelRevision++,
  { flush: "sync" },
);
/** 地址变化后失效旧版本和连通结果，避免显示另一服务的信息。 */
function handleEndpointChange(): void {
  if (form.value) form.value.model = "";
  tests.value = {};
}
/** 连接参数变更即清空旧结果，加载或重置草稿也不保留测试结论。 */
watch(
  () => form.value,
  () => {
    tests.value = {};
  },
  { deep: true },
);
/** 运行对应服务的真实探针，测试结论仅关联当前配置草稿。 */
async function testConnection(id: string) {
  if (!form.value || testing.value) return;
  const connection = form.value.connections.find((item) => item.id === id);
  const modelKey =
    id === "generation" || id === "reranker" || id === "multimodal"
      ? id
      : undefined;
  const modelService = modelKey ? form.value[modelKey] : undefined;
  if (modelKey && !modelService?.enabled) return;
  const endpoint =
    id === "vector"
      ? form.value.endpoint
      : modelKey
        ? modelService?.endpoint
        : connection?.endpoint;
  if (!endpoint?.trim()) {
    message.warning(tr("endpointRequired"));
    return;
  }
  if (modelKey && !modelService?.model.trim()) {
    message.warning(tr(`${modelKey}Required`));
    return;
  }
  const draft = form.value;
  const revision = modelRevision;
  const parameters = JSON.stringify(
    id === "vector" ? endpoint : (modelService ?? connection),
  );
  testing.value = id;
  try {
    const result: ConnectionTest | undefined =
      id === "vector"
        ? await testVectorConnection(endpoint)
        : id === "generation" && modelService
          ? await testGenerationConnection({ ...modelService })
          : id === "reranker" && modelService
            ? await testRerankerConnection({ ...modelService })
            : id === "multimodal" && modelService
              ? await testMultimodalConnection({ ...modelService })
              : connection
                ? await testStorageConnection(connection)
                : undefined;
    if (!result?.ok) throw new Error(tr("failed"));
    // 丢弃重置或修改参数期间返回的结果。
    if (
      form.value !== draft ||
      (modelKey && revision !== modelRevision) ||
      JSON.stringify(
        id === "vector"
          ? draft.endpoint
          : modelKey
            ? draft[modelKey]
            : draft.connections.find((item) => item.id === id),
      ) !== parameters
    )
      return;
    if (id === "vector") draft.model = result.model ?? "";
    await nextTick();
    tests.value = {
      ...tests.value,
      [id]: {
        ok: true,
        text:
          id === "vector"
            ? tr("vectorTestPassed", { dimension: result.dimension ?? 0 })
            : modelKey
              ? tr(`${modelKey}TestPassed`, {
                  model: result.model ?? "",
                  elapsedMs: result.elapsedMs ?? 0,
                })
              : tr("storageTestPassed"),
      },
    };
  } catch (cause) {
    if (
      form.value !== draft ||
      (modelKey && revision !== modelRevision) ||
      JSON.stringify(
        id === "vector"
          ? draft.endpoint
          : modelKey
            ? draft[modelKey]
            : draft.connections.find((item) => item.id === id),
      ) !== parameters
    )
      return;
    tests.value = {
      ...tests.value,
      [id]: {
        ok: false,
        text: cause instanceof Error ? cause.message : tr("failed"),
      },
    };
  } finally {
    testing.value = undefined;
  }
}
// 页面卸载后不再发布尚未完成的连接测试结论。
onUnmounted(() => {
  modelRevision++;
});
onMounted(load);
</script>
<template>
  <main class="search-settings-page">
    <a-result v-if="!admin" status="403" :title="tr('forbidden')" />
    <a-result v-else-if="error" status="error" :title="tr('loadFailed')"
      ><template #extra
        ><a-button @click="load">{{ tr("retry") }}</a-button></template
      ></a-result
    >
    <DmAppFormPageShell v-else>
      <h1 class="font-xl font-bold m-0 m-b-20">{{ tr("settings") }}</h1>
      <a-form v-if="form" class="app-form-page-form" layout="vertical">
        <h2 class="font-md font-bold">{{ tr("service") }}</h2>
        <div class="sset-service-row flex gap-16">
          <a-form-item :label="tr('endpoint')" required>
            <a-input
              v-model:value="form.endpoint"
              :placeholder="tr('endpointPlaceholder')"
              @change="handleEndpointChange"
            />
          </a-form-item>
          <a-form-item :label="tr('model')" class="sset-model-field">
            <div class="sset-model-controls items-center gap-8">
              <a-input :value="form.model" disabled />

              <a-tooltip :title="tr('serviceTest')">
                <a-button
                  :aria-label="tr('serviceTest')"
                  :loading="testing === 'vector'"
                  :disabled="!!testing && testing !== 'vector'"
                  @click="testConnection('vector')"
                  ><template #icon><ApiOutlined /></template
                ></a-button>
              </a-tooltip>
              <span
                v-if="tests.vector"
                role="status"
                class="sset-test-result"
                :class="{ 'sset-test-result--error': !tests.vector.ok }"
                >{{ tests.vector.text }}</span
              >
            </div>
          </a-form-item>
        </div>
        <a-form-item :label="tr('defaultThreshold')" required
          ><a-input-number
            v-model:value="form.threshold"
            :min="0"
            :max="1"
            :step="0.05"
            :precision="2"
        /></a-form-item>
        <a-form-item :label="tr('retention')" required
          ><a-input-number
            v-model:value="form.historyDays"
            :min="1"
            :precision="0"
        /></a-form-item>
        <template v-if="form.generation">
          <a-divider />
          <h2 class="font-md font-bold">{{ tr("generationService") }}</h2>
          <a-form-item :label="tr('generationEnabled')">
            <a-switch
              v-model:checked="form.generation.enabled"
              :aria-label="tr('generationEnabled')"
            />
          </a-form-item>
          <div class="sset-service-row flex gap-16">
            <a-form-item
              :label="tr('generationEndpoint')"
              :required="form.generation.enabled"
            >
              <a-input
                v-model:value="form.generation.endpoint"
                :aria-label="tr('generationEndpoint')"
                :disabled="!form.generation.enabled"
                :placeholder="tr('endpointPlaceholder')"
              />
            </a-form-item>
            <a-form-item
              :label="tr('generationModel')"
              :required="form.generation.enabled"
              class="sset-model-field"
            >
              <div class="sset-model-controls items-center gap-8">
                <a-input
                  v-model:value="form.generation.model"
                  :aria-label="tr('generationModel')"
                  :disabled="!form.generation.enabled"
                />
                <a-tooltip :title="tr('generationTest')">
                  <a-button
                    :aria-label="tr('generationTest')"
                    :loading="testing === 'generation'"
                    :disabled="
                      !form.generation.enabled ||
                      (!!testing && testing !== 'generation')
                    "
                    @click="testConnection('generation')"
                    ><template #icon><ApiOutlined /></template
                  ></a-button>
                </a-tooltip>
                <span
                  v-if="tests.generation"
                  role="status"
                  class="sset-test-result"
                  :class="{ 'sset-test-result--error': !tests.generation.ok }"
                  >{{ tests.generation.text }}</span
                >
              </div>
            </a-form-item>
          </div>
        </template>
        <template v-if="form.multimodal">
          <a-divider />
          <h2 class="font-md font-bold">{{ tr("multimodalService") }}</h2>
          <a-form-item :label="tr('multimodalEnabled')">
            <a-switch
              v-model:checked="form.multimodal.enabled"
              :aria-label="tr('multimodalEnabled')"
            />
          </a-form-item>
          <div class="sset-service-row flex gap-16">
            <a-form-item
              :label="tr('multimodalEndpoint')"
              :required="form.multimodal.enabled"
            >
              <a-input
                v-model:value="form.multimodal.endpoint"
                :aria-label="tr('multimodalEndpoint')"
                :disabled="!form.multimodal.enabled"
                :placeholder="tr('endpointPlaceholder')"
              />
            </a-form-item>
            <a-form-item
              :label="tr('multimodalModel')"
              :required="form.multimodal.enabled"
              class="sset-model-field"
            >
              <div class="sset-model-controls items-center gap-8">
                <a-input
                  v-model:value="form.multimodal.model"
                  :aria-label="tr('multimodalModel')"
                  :disabled="!form.multimodal.enabled"
                />
                <a-tooltip :title="tr('multimodalTest')">
                  <a-button
                    :aria-label="tr('multimodalTest')"
                    :loading="testing === 'multimodal'"
                    :disabled="
                      !form.multimodal.enabled ||
                      (!!testing && testing !== 'multimodal')
                    "
                    @click="testConnection('multimodal')"
                    ><template #icon><ApiOutlined /></template
                  ></a-button>
                </a-tooltip>
                <span
                  v-if="tests.multimodal"
                  role="status"
                  class="sset-test-result"
                  :class="{ 'sset-test-result--error': !tests.multimodal.ok }"
                  >{{ tests.multimodal.text }}</span
                >
              </div>
            </a-form-item>
          </div>
          <ScenePromptEditor
            v-if="store.scenes?.length"
            v-model="scenePrompts"
            :scenes="store.scenes"
            :disabled="!form.multimodal.enabled || saving"
          />
        </template>
        <template v-if="form.reranker">
          <a-divider />
          <h2 class="font-md font-bold">{{ tr("rerankerService") }}</h2>
          <a-form-item :label="tr('rerankerEnabled')">
            <a-switch
              v-model:checked="form.reranker.enabled"
              :aria-label="tr('rerankerEnabled')"
            />
          </a-form-item>
          <div class="sset-service-row flex gap-16">
            <a-form-item
              :label="tr('rerankerEndpoint')"
              :required="form.reranker.enabled"
            >
              <a-input
                v-model:value="form.reranker.endpoint"
                :aria-label="tr('rerankerEndpoint')"
                :disabled="!form.reranker.enabled"
                :placeholder="tr('endpointPlaceholder')"
              />
            </a-form-item>
            <a-form-item
              :label="tr('rerankerModel')"
              :required="form.reranker.enabled"
              class="sset-model-field"
            >
              <div class="sset-model-controls items-center gap-8">
                <a-input
                  v-model:value="form.reranker.model"
                  :aria-label="tr('rerankerModel')"
                  :disabled="!form.reranker.enabled"
                />
                <a-tooltip :title="tr('rerankerTest')">
                  <a-button
                    :aria-label="tr('rerankerTest')"
                    :loading="testing === 'reranker'"
                    :disabled="
                      !form.reranker.enabled ||
                      (!!testing && testing !== 'reranker')
                    "
                    @click="testConnection('reranker')"
                    ><template #icon><ApiOutlined /></template
                  ></a-button>
                </a-tooltip>
                <span
                  v-if="tests.reranker"
                  role="status"
                  class="sset-test-result"
                  :class="{ 'sset-test-result--error': !tests.reranker.ok }"
                  >{{ tests.reranker.text }}</span
                >
              </div>
            </a-form-item>
          </div>
          <a-form-item :label="tr('defaultRerankThreshold')" required>
            <a-input-number
              v-model:value="form.reranker.threshold"
              :min="0"
              :max="1"
              :step="0.05"
              :precision="2"
              :disabled="!form.reranker.enabled"
              :placeholder="tr('rerankThresholdPlaceholder')"
              :aria-label="tr('defaultRerankThreshold')"
            />
          </a-form-item>
        </template>
      </a-form>
      <a-divider />
      <div class="flex-between items-center gap-12 m-b-16">
        <h2 class="font-md font-bold m-0">{{ tr("connections") }}</h2>
        <a-button @click="addConnection"
          ><PlusOutlined />{{ tr("addConnection") }}</a-button
        >
      </div>
      <div v-if="form" class="sset-connections">
        <div
          v-for="connection in form.connections"
          :key="connection.id"
          class="sset-connection pd-20"
        >
          <div class="flex-between items-center m-b-16">
            <a-switch
              v-model:checked="connection.enabled"
              :aria-label="tr('enabled')"
            /><a-tooltip :title="tr('delete')"
              ><a-button
                type="text"
                danger
                :aria-label="tr('delete')"
                @click="removeConnection(connection.id)"
                ><DeleteOutlined /></a-button
            ></a-tooltip>
          </div>
          <a-form layout="vertical" class="sset-grid"
            ><a-form-item :label="tr('connectionName')"
              ><a-input v-model:value="connection.name" /></a-form-item
            ><a-form-item :label="tr('endpoint')" required
              ><a-input
                v-model:value="connection.endpoint"
                :placeholder="tr('endpointPlaceholder')" /></a-form-item
            ><a-form-item :label="tr('bucket')"
              ><a-input v-model:value="connection.bucket" /></a-form-item
            ><a-form-item :label="tr('prefix')"
              ><a-input v-model:value="connection.prefix" /></a-form-item
          ></a-form>
          <div class="items-center gap-8">
            <a-tooltip :title="tr('serviceTest')"
              ><a-button
                :aria-label="tr('serviceTest')"
                :loading="testing === connection.id"
                :disabled="!!testing && testing !== connection.id"
                @click="testConnection(connection.id)"
                ><template #icon><ApiOutlined /></template></a-button
            ></a-tooltip>
            <span
              v-if="tests[connection.id]"
              role="status"
              class="sset-test-result"
              :class="{ 'sset-test-result--error': !tests[connection.id]?.ok }"
              >{{ tests[connection.id]?.text }}</span
            >
          </div>
        </div>
      </div>
      <template #actions
        ><a-button type="primary" :loading="saving" @click="save">{{
          tr("saveConfig")
        }}</a-button
        ><a-button :disabled="saving" @click="load">{{
          tr("reset")
        }}</a-button></template
      >
    </DmAppFormPageShell>
  </main>
</template>
<style scoped>
.search-settings-page {
  height: 100%;
}
.sset-service-row {
  flex-wrap: nowrap;
  overflow-x: auto;
}
.sset-service-row > :deep(.ant-form-item) {
  flex: 0 0 400px;
  width: 400px;
}
/* 测试控件紧随模型输入，结果增长不挤压模型宽度。 */
.sset-service-row > .sset-model-field {
  flex: 0 0 auto;
  width: auto;
}
/* 覆盖表单壳400px内容限制，让模型、按钮和结果按固有尺寸排列。 */
.search-settings-page
  .sset-model-field
  :deep(.ant-form-item-control-input-content) {
  width: max-content;
  max-width: none;
}
.sset-model-controls > :deep(.ant-input) {
  flex: 0 0 400px;
  width: 400px;
}
.sset-model-controls > :deep(.ant-btn) {
  flex-shrink: 0;
}
/* 服务地址与模型同行时，表单宽度只在此页扩展。 */
.search-settings-page :deep(.app-form-page-form) {
  width: min(1400px, 100%);
}
.sset-test-result {
  flex-shrink: 0;
  white-space: nowrap;
  color: var(--dm-success);
}
.sset-test-result--error {
  color: var(--dm-error);
}
.sset-muted {
  color: var(--dm-text-3);
}
.sset-connections {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.sset-connection {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.sset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}
@media (max-width: 1100px) {
  .sset-connections {
    grid-template-columns: 1fr;
  }
}
</style>
