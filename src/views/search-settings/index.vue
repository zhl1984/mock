<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { message } from "ant-design-vue";
import { PlusOutlined, DeleteOutlined } from "@ant-design/icons-vue";
import { saveSettings, type SearchSettings } from "@/api/semantic-search";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { useUserStore } from "@/stores/user";
import { useSearchText } from "@/views/semantic-search/useText";
const { tr } = useSearchText();
const store = useSemanticSearchStore();
const user = useUserStore();
const form = ref<SearchSettings>();
const saving = ref(false);
const upgrade = ref(false);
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
const draftVersion = ref("");
/** 只复制配置草稿，不让输入直接修改共享集合。 */
async function load() {
  try {
    await store.refresh();
    form.value = structuredClone(store.state!.settings);
    error.value = false;
  } catch {
    error.value = true;
  }
}
/** 仅管理员能保存；失败保留全部表单输入。 */
async function save() {
  if (!form.value) return;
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
/** 模拟升级保持原模型可用，用户完成后才写入新版本。 */
async function finishUpgrade() {
  if (!form.value || !draftVersion.value.trim()) return;
  form.value.model = draftVersion.value.trim();
  await save();
  upgrade.value = false;
}
const tests = shallowRef<string[]>([]);
/** 连接测试只展示设计反馈，不调用任何真实远程地址。 */
function testConnection(id: string) {
  tests.value = [...tests.value, id];
  message.info(tr("testFeedback"));
}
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
        <a-form-item :label="tr('endpoint')"
          ><a-input
            v-model:value="form.endpoint"
            :placeholder="tr('endpointPlaceholder')"
        /></a-form-item>
        <a-form-item :label="tr('model')" required
          ><a-input v-model:value="form.model"
        /></a-form-item>
        <div class="items-center gap-8 m-b-24">
          <a-button @click="testConnection('vector')">{{
            tr("serviceTest")
          }}</a-button
          ><a-button
            @click="
              upgrade = true;
              draftVersion = form.model;
            "
            >{{ tr("upgrade") }}</a-button
          >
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
            ><a-form-item :label="tr('endpoint')"
              ><a-input
                v-model:value="connection.endpoint"
                :placeholder="tr('endpointPlaceholder')" /></a-form-item
            ><a-form-item :label="tr('bucket')"
              ><a-input v-model:value="connection.bucket" /></a-form-item
            ><a-form-item :label="tr('prefix')"
              ><a-input
                v-model:value="connection.prefix" /></a-form-item></a-form
          ><a-button @click="testConnection(connection.id)">{{
            tr("serviceTest")
          }}</a-button>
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
    <a-modal
      :open="upgrade"
      :title="tr('upgrade')"
      :ok-text="tr('finishJob')"
      centered
      @ok="finishUpgrade"
      @cancel="upgrade = false"
      ><a-form layout="vertical"
        ><a-form-item :label="tr('model')"
          ><a-input v-model:value="draftVersion" /></a-form-item></a-form
      ><a-progress :percent="50" status="active"
    /></a-modal>
  </main>
</template>
<style scoped>
.search-settings-page {
  height: 100%;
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
