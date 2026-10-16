<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message, Modal } from "ant-design-vue";
import { CopyOutlined, DeleteOutlined } from "@ant-design/icons-vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import PropertyEditor from "./components/PropertyEditor.vue";
import NewLabelRow from "./components/NewLabelRow.vue";
import ModelMatchCard from "./components/ModelMatchCard.vue";
import ModelMappingEditor from "./components/ModelMappingEditor.vue";
import { useTemplateEditor } from "./useTemplateEditor";
import { useTemplateJsonEditor } from "./useTemplateJsonEditor";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const editor = useTemplateEditor();
const {
  draft,
  tools,
  loading,
  saving,
  loadError,
  saveError,
  issue,
  activeTab,
  labelGroup,
  modelLabels,
  modelLoading,
  modelLoadError,
  selectedIds,
  visibleLabels,
  visiblePendingLabels,
  selectedLabel,
} = editor;
const page = ref<HTMLElement>();
/** 为编辑子页设置“标签模板 / 编辑模板”二级面包屑，便于返回上级列表。 */
function setBreadcrumb(): void {
  setLayoutPath?.(() => [
    {
      path: "/label-template",
      title: t("labelTemplate.title"),
    },
    {
      path: route.fullPath,
      title: t("labelTemplate.breadcrumbEditTitle"),
    },
  ]);
}
const jsonEditor = useTemplateJsonEditor(editor);
const { mode, jsonText, jsonError, busy } = jsonEditor;
const propertyErrorId = ref<string>();

/** 工具候选来自 API，组件不根据模板名称推断真实工具关系。 */
const toolOptions = computed(() =>
  tools.value.map((tool) => ({ label: tool.name, value: tool.id })),
);
/** 已匹配标记由草稿关系派生，改名或切换 Tab 不建立额外状态。 */
const mappedLabelIds = computed(
  () =>
    new Set(
      draft.value?.mappings
        .filter((mapping) => mapping.modelLabelId)
        .map((mapping) => mapping.labelId) ?? [],
    ),
);
/** 全局标签没有工具配置，也不提供颜色编辑。 */
const isGlobal = computed(() => activeTab.value === "globalLabels");
/** 接口要求两组标签均参与模型匹配，合并展示但仍使用同一草稿关系。 */
const matchingLabels = computed(() => [
  ...(draft.value?.labels ?? []),
  ...(draft.value?.globalLabels ?? []),
]);
/** 原生色板只接收六位颜色；显示兜底不写入草稿，也不用于全局标签。 */
const pickerColor = computed(() =>
  /^#[\da-f]{6}$/i.test(selectedLabel.value?.color ?? "")
    ? selectedLabel.value!.color
    : "#000000",
);

/** 路由内切换模板时重新加载，Vue 在卸载时自动清理监听。 */
watch(
  () => route.params.id,
  () => {
    void editor.load(String(route.params.id));
  },
  { immediate: true },
);
onMounted(setBreadcrumb);
/** 重试详情和候选，失败时不保留可误提交的旧模板。 */
function handleRetry() {
  void editor.load(String(route.params.id));
}
/** 选择只改变定位，切换后输入仍在同一草稿。 */
function handleSelect(id: string) {
  selectedIds.value[labelGroup.value] = id;
}
/** 原生颜色事件转换放在脚本中，模板不包含类型断言。 */
function handleColor(event: Event) {
  if (selectedLabel.value && event.target instanceof HTMLInputElement)
    selectedLabel.value.color = event.target.value;
}
/** 删除先确认，操作仅改变草稿，最终仍需页面保存。 */
function handleDelete(id: string) {
  const label = visibleLabels.value.find((item) => item.id === id);
  if (!label) return;
  Modal.confirm({
    title: t("labelTemplate.editor.deleteLabel", {
      name: label.name || t("labelTemplate.editor.unnamed"),
    }),
    okText: t("labelTemplate.actions.delete"),
    cancelText: t("labelTemplate.actions.cancel"),
    okButtonProps: { danger: true },
    onOk: () => editor.removeLabel(id),
  });
}
/** 取消不请求保存，重进时读取最近一次已保存详情。 */
function handleCancel() {
  if (!busy.value) void router.push({ name: "label-template" });
}
/** 单选按钮值先收窄再交给受控切换，JSON 无效时不能提前显示编辑表单。 */
function handleModeChange(value: string | number | boolean) {
  if (value === "edit" || value === "json") void jsonEditor.changeMode(value);
}
/** JSON 先解析同一草稿再统一保存；可视化模式按首错定位，JSON 失败保留原文。 */
async function handleSave() {
  if (busy.value) return;
  if (mode.value === "json" && !(await jsonEditor.applyJson())) return;
  propertyErrorId.value = undefined;
  await nextTick();
  if (await editor.save()) {
    if (mode.value === "json") jsonEditor.refreshText();
    message.success(t("labelTemplate.editor.saveSuccess"));
    return;
  }
  if (!issue.value || mode.value === "json") return;
  propertyErrorId.value = issue.value.propertyId;
  await nextTick();
  // 属性展开由子组件负责，基础字段在页内聚焦，帮助定位跨标签错误。
  if (!issue.value.propertyId) {
    const field = page.value?.querySelector<HTMLElement>(
      `[data-editor-field="${issue.value.field}"] input`,
    );
    field?.focus();
    field?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }
}
</script>

<template>
  <section
    ref="page"
    class="label-template-edit secondary-form-page flex-column"
  >
    <a-spin v-if="loading" class="lte-loading" />
    <a-result v-else-if="loadError" status="error" :title="loadError">
      <template #extra>
        <a-space>
          <a-button @click="handleCancel">{{
            t("labelTemplate.actions.back")
          }}</a-button>
          <a-button type="primary" @click="handleRetry">{{
            t("labelTemplate.actions.retry")
          }}</a-button>
        </a-space>
      </template>
    </a-result>
    <template v-else-if="draft">
      <header class="lte-toolbar flex-between gap-12 pd-12">
        <div class="lte-name" data-editor-field="name">
          <a-input
            v-model:value="draft.name"
            :maxlength="50"
            :disabled="busy || mode === 'json'"
            :aria-label="t('labelTemplate.table.name')"
            :placeholder="t('labelTemplate.create.placeholders.name')"
          />
        </div>
        <a-radio-group
          :value="mode"
          button-style="outline"
          :disabled="busy"
          :aria-label="t('labelTemplate.editor.mode')"
          @update:value="handleModeChange"
        >
          <a-radio-button value="edit">{{
            t("labelTemplate.editor.visualMode")
          }}</a-radio-button>
          <a-radio-button value="json">{{
            t("labelTemplate.editor.jsonMode")
          }}</a-radio-button>
        </a-radio-group>
      </header>
      <div class="lte-body flex-column flex-1 pd-12">
        <a-alert
          v-if="issue"
          class="m-b-12"
          type="error"
          show-icon
          :message="t(issue.messageKey)"
        />
        <a-alert
          v-if="saveError"
          class="m-b-12"
          type="error"
          show-icon
          :message="saveError"
        />
        <a-alert
          v-if="jsonError"
          class="m-b-12"
          type="error"
          show-icon
          :message="jsonError"
        />
        <div
          v-if="mode === 'json'"
          class="lte-json flex-column gap-12 flex-1 pd-12"
        >
          <a-textarea
            v-model:value="jsonText"
            class="lte-json-input flex-1"
            :aria-label="t('labelTemplate.editor.jsonContent')"
            :aria-invalid="Boolean(jsonError)"
            :disabled="busy"
            :spellcheck="false"
            wrap="off"
          />
        </div>
        <div v-else class="lte-editor flex flex-1 gap-12">
          <a-tabs
            v-model:active-key="activeTab"
            class="lte-tabs"
            tab-position="left"
            :animated="false"
          >
            <a-tab-pane
              key="labels"
              :tab="t('labelTemplate.editor.labels')"
              :disabled="saving"
            />
            <a-tab-pane
              key="globalLabels"
              :tab="t('labelTemplate.editor.globalLabels')"
              :disabled="saving"
            />
            <a-tab-pane
              key="models"
              :tab="t('labelTemplate.editor.modelLabels')"
              :disabled="saving"
            />
          </a-tabs>
          <div
            v-if="activeTab === 'models'"
            class="lte-model-page flex-1 pd-12"
          >
            <ModelMatchCard
              v-model:checked="draft.modelMatched"
              :disabled="saving"
              class="lte-model-content"
            >
              <template v-if="draft.modelMatched">
                <a-spin v-if="modelLoading" />
                <a-alert
                  v-else-if="modelLoadError"
                  type="error"
                  :message="modelLoadError"
                  show-icon
                >
                  <template #action>
                    <a-button
                      :disabled="saving"
                      @click="editor.loadModelLabels"
                      >{{ t("labelTemplate.actions.retry") }}</a-button
                    >
                  </template>
                </a-alert>
                <a-empty
                  v-else-if="!modelLabels.length"
                  :description="t('labelTemplate.editor.matching.empty')"
                />
                <ModelMappingEditor
                  v-else
                  v-model:mappings="draft.mappings"
                  :labels="matchingLabels"
                  :candidates="modelLabels"
                  :disabled="saving"
                />
              </template>
            </ModelMatchCard>
          </div>
          <div v-else class="lte-workspace flex-1">
            <aside class="lte-sidebar flex-column pd-24">
              <div class="flex-between gap-8 m-b-12">
                <h3 class="font-md font-bold m-0 items-center gap-8">
                  {{ t("labelTemplate.editor.labelGroup") }}
                  <a-badge
                    :count="visibleLabels.length"
                    show-zero
                    class="lte-count-badge"
                  />
                </h3>
                <a-button
                  type="link"
                  :disabled="saving"
                  @click="editor.addLabel"
                  >{{ t("labelTemplate.editor.addLabel") }}</a-button
                >
              </div>
              <p class="lte-muted m-b-12">
                {{
                  t(
                    isGlobal
                      ? "labelTemplate.editor.globalHint"
                      : "labelTemplate.editor.labelHint",
                  )
                }}
              </p>
              <div class="lte-label-list flex-1 flex-column gap-8">
                <div
                  v-for="label in visibleLabels"
                  :key="label.id"
                  class="lte-label flex-between gap-8"
                  :class="{
                    'lte-label--selected': selectedLabel?.id === label.id,
                  }"
                >
                  <button
                    class="lte-select items-center gap-12 flex-1"
                    :disabled="saving"
                    :aria-pressed="selectedLabel?.id === label.id"
                    @click="handleSelect(label.id)"
                  >
                    <span
                      v-if="label.color"
                      class="lte-color"
                      :style="{ backgroundColor: label.color }"
                    />
                    <span class="lte-label-name">{{
                      label.name || t("labelTemplate.editor.unnamed")
                    }}</span>
                  </button>
                  <a-tag
                    v-if="mappedLabelIds.has(label.id)"
                    color="blue"
                    class="m-0"
                    >{{ t("labelTemplate.editor.mapped") }}</a-tag
                  >
                  <a-button
                    type="text"
                    size="small"
                    :disabled="saving"
                    :aria-label="t('labelTemplate.editor.copyLabel')"
                    :title="t('labelTemplate.editor.copyLabel')"
                    @click="editor.duplicateLabel(label.id)"
                    ><CopyOutlined
                  /></a-button>
                  <a-button
                    type="text"
                    size="small"
                    :disabled="saving"
                    :aria-label="t('labelTemplate.editor.removeLabel')"
                    :title="t('labelTemplate.editor.removeLabel')"
                    @click="handleDelete(label.id)"
                    ><DeleteOutlined
                  /></a-button>
                </div>
                <div
                  v-for="label in visiblePendingLabels"
                  :key="label.id"
                  class="lte-label lte-label--selected"
                >
                  <NewLabelRow
                    v-model:name="label.name"
                    v-model:color="label.color"
                    :show-color="!isGlobal"
                    :disabled="saving"
                    @confirm="editor.confirmLabel(label.id)"
                    @remove="editor.removePendingLabel(label.id)"
                  />
                </div>
              </div>
            </aside>
            <main
              class="lte-content secondary-form-body flex-column gap-12 pd-24"
            >
              <template v-if="selectedLabel">
                <section>
                  <h3 class="font-md font-bold m-b-12">
                    {{ t("labelTemplate.editor.basicInfo") }}
                  </h3>
                  <a-form
                    layout="vertical"
                    :disabled="saving"
                    class="lte-basic"
                  >
                    <a-form-item
                      :label="t('labelTemplate.editor.labelName')"
                      required
                      data-editor-field="labelName"
                    >
                      <a-input
                        v-model:value="selectedLabel.name"
                        :aria-label="t('labelTemplate.editor.labelName')"
                        :placeholder="t('labelTemplate.editor.labelName')"
                      />
                    </a-form-item>
                    <a-form-item
                      v-if="!isGlobal"
                      :label="t('labelTemplate.editor.tool')"
                      required
                      data-editor-field="tool"
                    >
                      <a-select
                        v-model:value="selectedLabel.toolId"
                        :aria-label="t('labelTemplate.editor.tool')"
                        :options="toolOptions"
                        :placeholder="t('labelTemplate.editor.selectTool')"
                      />
                    </a-form-item>
                    <a-form-item
                      v-if="!isGlobal"
                      :label="t('labelTemplate.editor.color')"
                      data-editor-field="color"
                    >
                      <input
                        class="lte-color-picker"
                        type="color"
                        :value="pickerColor"
                        :disabled="saving"
                        :aria-label="t('labelTemplate.editor.colorPicker')"
                        @input="handleColor"
                      />
                    </a-form-item>
                  </a-form>
                </section>
                <a-form layout="vertical" :disabled="saving">
                  <PropertyEditor
                    :key="selectedLabel.id"
                    v-model:properties="selectedLabel.properties"
                    :disabled="saving"
                    :error-property-id="propertyErrorId"
                  />
                </a-form>
              </template>
              <a-empty
                v-else
                class="lte-empty"
                :description="t('labelTemplate.editor.selectLabel')"
              />
            </main>
          </div>
        </div>
      </div>
      <footer
        class="lte-footer secondary-form-footer items-center gap-12 pd-y-12"
      >
        <a-button
          type="primary"
          :loading="saving"
          :disabled="busy"
          @click="handleSave"
          >{{ t("labelTemplate.editor.save") }}</a-button
        >
        <a-button :disabled="busy" @click="handleCancel">{{
          t("labelTemplate.actions.cancel")
        }}</a-button>
      </footer>
    </template>
  </section>
</template>

<style scoped>
.label-template-edit {
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-layout);
}
.lte-toolbar,
.lte-footer {
  flex-shrink: 0;
  background: var(--dm-bg-container);
}
.lte-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  justify-content: initial;
  border-bottom: 1px solid var(--dm-border);
}
.lte-toolbar :deep(.ant-radio-group) {
  grid-column: 2;
  justify-self: center;
}
.lte-name {
  grid-column: 1;
  width: 320px;
  max-width: 100%;
}
.lte-body {
  min-height: 0;
  overflow: hidden;
}
.lte-tabs {
  flex: 0 0 120px;
  min-height: 0;
  background: var(--dm-bg-container);
}
.lte-tabs :deep(.ant-tabs-nav) {
  width: 100%;
  margin: 0;
  padding-top: 12px;
}
.lte-tabs :deep(.ant-tabs-tab) {
  min-height: 60px;
  margin: 0;
  padding: 12px 16px;
  justify-content: center;
}
.lte-tabs :deep(.ant-tabs-tab + .ant-tabs-tab) {
  margin: 0;
}
/* 原型使用文字下划线标记纵向选中项，隐藏原生竖线及空内容区。 */
.lte-tabs :deep(.ant-tabs-ink-bar),
.lte-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
.lte-tabs :deep(.ant-tabs-tab-btn) {
  padding-bottom: 8px;
  border-bottom: 2px solid transparent;
}
.lte-tabs :deep(.ant-tabs-tab-active .ant-tabs-tab-btn) {
  border-bottom-color: var(--dm-primary);
}
.lte-workspace {
  display: grid;
  grid-template-columns: clamp(320px, 26%, 520px) minmax(0, 1fr);
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-container);
}
.lte-sidebar {
  min-height: 0;
  overflow: hidden;
  border-right: 1px solid var(--dm-border);
}
.lte-count-badge :deep(.ant-badge-count) {
  min-width: 20px;
  height: 20px;
  padding: 0;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.04);
  box-shadow: none;
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
  font-weight: 700;
  line-height: 20px;
}
.lte-label-list {
  min-height: 0;
  overflow-y: auto;
}
.lte-content {
  min-width: 0;
  overflow-y: auto;
}
.lte-muted {
  color: var(--dm-text-3);
  overflow-wrap: anywhere;
}
.lte-label {
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 6px;
}
.lte-label--selected {
  border-color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.lte-select {
  min-width: 0;
  padding: 4px;
  border: none;
  color: inherit;
  text-align: left;
  background: transparent;
  cursor: pointer;
}
.lte-select:disabled {
  cursor: not-allowed;
}
.lte-label-name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.lte-color {
  display: inline-block;
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  border: 1px solid var(--dm-border);
  border-radius: 2px;
}
.lte-basic {
  display: grid;
  grid-template-columns: minmax(180px, 300px) minmax(180px, 300px) minmax(
      80px,
      auto
    );
  gap: 12px;
}
.lte-basic :deep(.ant-form-item) {
  margin-bottom: 0;
}
.lte-color-picker {
  width: 36px;
  height: 32px;
  padding: 2px;
  border: 1px solid var(--dm-border);
  border-radius: 4px;
  background: var(--dm-bg-container);
  cursor: pointer;
}
.lte-model-page,
.lte-json {
  min-height: 0;
  overflow-y: auto;
  background: var(--dm-bg-container);
}
.lte-model-content {
  width: 820px;
  max-width: 100%;
}
.lte-json {
  --lte-json-background: rgb(17, 24, 39);
  --lte-json-color: rgb(209, 250, 229);
  background-color: var(--lte-json-background);
}
/* JSON 使用固定深色编辑区，覆盖输入框悬停与聚焦时的主题边框和光晕。 */
.lte-json-input.ant-input,
.lte-json-input.ant-input:hover,
.lte-json-input.ant-input:focus,
.lte-json-input.ant-input:focus-visible {
  background-color: var(--lte-json-background);
  color: var(--lte-json-color);
  border-color: transparent;
  box-shadow: none;
  outline: none;
  color-scheme: dark;
}
.lte-json-input {
  min-height: 240px;
  resize: none;
  font-family: Consolas, Monaco, monospace;
  line-height: 1.6;
  tab-size: 2;
}
.lte-footer {
  border-top: 1px solid var(--dm-border);
}
.lte-footer :deep(.ant-btn) {
  min-width: 88px;
}
.lte-loading,
.lte-empty {
  margin: auto;
}
@media (max-width: 1200px) {
  .lte-basic {
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  }
}
@media (max-width: 760px) {
  .lte-toolbar {
    grid-template-columns: minmax(0, 1fr);
  }
  .lte-toolbar :deep(.ant-radio-group),
  .lte-name {
    grid-column: 1;
    justify-self: stretch;
  }
  .lte-workspace {
    display: block;
    overflow-y: auto;
  }
  .lte-sidebar,
  .lte-content {
    overflow: visible;
  }
  .lte-footer {
    flex-wrap: wrap;
  }
}
</style>
