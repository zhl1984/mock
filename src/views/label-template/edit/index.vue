<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, watch } from "vue";
import type { Component } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message, Modal } from "ant-design-vue";
import {
  CopyOutlined,
  DeleteOutlined,
  TagOutlined,
  GlobalOutlined,
  RobotOutlined,
  ClockCircleOutlined,
  BorderOutlined,
} from "@ant-design/icons-vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import PropertyEditor from "./components/PropertyEditor.vue";
import LabelColorPicker from "./components/LabelColorPicker.vue";
import NewLabelRow from "./components/NewLabelRow.vue";
import ModelMatchCard from "./components/ModelMatchCard.vue";
import ModelMappingEditor from "./components/ModelMappingEditor.vue";
import { useTemplateEditor } from "./useTemplateEditor";
import { useTemplateJsonEditor } from "./useTemplateJsonEditor";
import {
  editorSectionCopyKeys,
  editorTabKeys,
  editorTabLabelKey,
  isEmbodiedIntelligenceScene,
  isPlainLabelTab,
  type EditorTabKey,
} from "./embodied-scene";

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
/** 操作片段和全局标签没有工具配置，也不提供颜色编辑。 */
const plainLabel = computed(() => isPlainLabelTab(activeTab.value));
/** 具身智能按 dataTypeId 切换页签和文案，其他场景保持原三类标签。 */
const embodied = computed(() =>
  isEmbodiedIntelligenceScene(draft.value?.typeId),
);
const tabIcons: Record<EditorTabKey, Component> = {
  actionSegments: ClockCircleOutlined,
  labels: TagOutlined,
  globalLabels: GlobalOutlined,
  models: RobotOutlined,
};
/** 画面对象单独用框图标；操作片段用时钟，整段语义沿用全局标签图标。 */
const embodiedTabIcons: Partial<Record<EditorTabKey, Component>> = {
  labels: BorderOutlined,
};
/** 页签顺序和标题随场景变化，图标只负责区分入口。 */
const editorTabs = computed(() =>
  editorTabKeys(embodied.value).map((key) => ({
    key,
    icon: embodied.value
      ? (embodiedTabIcons[key] ?? tabIcons[key])
      : tabIcons[key],
    label: t(editorTabLabelKey(embodied.value, key)),
  })),
);
/** 左侧分组、基本信息和属性标题按当前页签取文案，表单结构保持不变。 */
const sectionCopy = computed(() => {
  const keys = editorSectionCopyKeys(embodied.value, activeTab.value);
  return {
    group: t(keys.group),
    add: t(keys.add),
    hint: t(keys.hint),
    basic: t(keys.basic),
    name: t(keys.name),
    tool: t(keys.tool),
    selectTool: t(keys.selectTool),
    color: t(keys.color),
    attributes: t(keys.attributes),
    attributeHint: t(keys.attributeHint),
  };
});
/** 模型匹配只展示自定义标签；其余标签仍保留在草稿中，不在此处建立映射行。 */
const matchingLabels = computed(() => draft.value?.labels ?? []);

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
/** 删除先确认，操作仅改变草稿，最终仍需页面保存。 */
function handleDelete(id: string) {
  const label = visibleLabels.value.find((item) => item.id === id);
  if (!label) return;
  Modal.confirm({
    class: "app-delete-confirm",
    okType: "primary",
    title: t("labelTemplate.editor.deleteLabel", {
      name: label.name || t("labelTemplate.editor.unnamed"),
    }),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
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
    await router.push({ name: "label-template" });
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
    <div v-else-if="loadError" class="pd-20">
      <a-space>
        <a-button @click="handleCancel">{{
          t("labelTemplate.actions.back")
        }}</a-button>
        <a-button type="primary" @click="handleRetry">{{
          t("labelTemplate.actions.retry")
        }}</a-button>
      </a-space>
    </div>
    <template v-else-if="draft">
      <header class="lte-toolbar pd-x-20 pd-y-12">
        <div class="lte-name items-center gap-8" data-editor-field="name">
          <span class="lte-name-label">{{
            t("labelTemplate.table.name")
          }}</span>
          <a-input
            v-model:value="draft.name"
            class="lte-name-input"
            :maxlength="50"
            :disabled="busy || mode === 'json'"
            :aria-label="t('labelTemplate.table.name')"
            :placeholder="t('labelTemplate.create.placeholders.name')"
          />
        </div>
        <!-- 分类入口上收到标题行；标签规则本轮不提供。 -->
        <a-tabs
          v-model:active-key="activeTab"
          class="lte-tabs"
          :animated="false"
        >
          <a-tab-pane
            v-for="tab in editorTabs"
            :key="tab.key"
            :disabled="saving"
            ><template #tab
              ><span class="items-center gap-8"
                ><component :is="tab.icon" />{{ tab.label }}</span
              ></template
            ></a-tab-pane
          >
        </a-tabs>
        <a-radio-group
          class="lte-mode"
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
      <div class="lte-body flex-column flex-1">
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
        <div v-else class="lte-editor flex flex-1">
          <div
            v-if="activeTab === 'models'"
            class="lte-model-page flex-1 pd-20"
          >
            <ModelMatchCard
              v-model:checked="draft.modelMatched"
              :disabled="saving"
              class="lte-model-content"
            >
              <template v-if="draft.modelMatched">
                <a-spin v-if="modelLoading" />
                <a-button
                  v-else-if="modelLoadError"
                  :disabled="saving"
                  @click="editor.loadModelLabels"
                  >{{ t("labelTemplate.actions.retry") }}</a-button
                >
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
            <aside class="lte-sidebar flex-column pd-20">
              <div class="flex-between gap-8 m-b-12">
                <h3 class="font-md font-bold m-0 items-center gap-8">
                  {{ sectionCopy.group }}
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
                  >{{ sectionCopy.add }}</a-button
                >
              </div>
              <p class="lte-muted font-xs m-b-12">
                {{ sectionCopy.hint }}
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
                    :show-color="!plainLabel"
                    :disabled="saving"
                    @confirm="editor.confirmLabel(label.id)"
                    @remove="editor.removePendingLabel(label.id)"
                  />
                </div>
              </div>
            </aside>
            <main class="lte-content flex-column gap-12 pd-20">
              <template v-if="selectedLabel">
                <section>
                  <h3 class="font-md font-bold m-b-12">
                    {{ sectionCopy.basic }}
                  </h3>
                  <a-form
                    layout="vertical"
                    :disabled="saving"
                    class="lte-basic"
                  >
                    <a-form-item
                      :label="sectionCopy.name"
                      required
                      data-editor-field="labelName"
                    >
                      <a-input
                        v-model:value="selectedLabel.name"
                        :aria-label="sectionCopy.name"
                        :placeholder="sectionCopy.name"
                      />
                    </a-form-item>
                    <a-form-item
                      v-if="!plainLabel"
                      :label="sectionCopy.tool"
                      required
                      data-editor-field="tool"
                    >
                      <a-select
                        v-model:value="selectedLabel.toolId"
                        :aria-label="sectionCopy.tool"
                        :options="toolOptions"
                        :placeholder="sectionCopy.selectTool"
                      />
                    </a-form-item>
                    <a-form-item
                      v-if="!plainLabel"
                      :label="sectionCopy.color"
                      data-editor-field="color"
                      class="lte-color-field"
                    >
                      <LabelColorPicker
                        v-model:value="selectedLabel.color"
                        :disabled="saving"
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
                    :title="sectionCopy.attributes"
                    :description="sectionCopy.attributeHint"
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
          size="large"
          :loading="saving"
          :disabled="busy"
          @click="handleSave"
          >{{ t("labelTemplate.editor.save") }}</a-button
        >
        <a-button size="large" :disabled="busy" @click="handleCancel">{{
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
  background: var(--dm-bg-container);
  border-radius: 8px;
}
.lte-toolbar,
.lte-footer {
  flex-shrink: 0;
  background: var(--dm-bg-container);
}
/* 左名称、中分类、右模式共用一行，并与名称输入垂直居中。 */
.lte-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  column-gap: 12px;
  justify-content: initial;
  border-bottom: 1px solid var(--dm-border);
}
.lte-name {
  grid-column: 1;
  justify-self: start;
  width: 100%;
  min-width: 0;
  max-width: 100%;
}
.lte-name-label {
  flex-shrink: 0;
  color: var(--dm-text);
  font-weight: 600;
}
/* 名称输入默认 240px，窄于左栏时收缩，避免挡住中间分类。 */
.lte-name-input {
  flex: 1 1 auto;
  width: 240px;
  min-width: 0;
  max-width: 240px;
}
.lte-mode {
  grid-column: 3;
  justify-self: end;
}
.lte-body {
  min-height: 0;
  overflow: hidden;
}
.lte-editor {
  min-height: 0;
  overflow: auto;
}
.lte-tabs {
  grid-column: 2;
  justify-self: center;
  width: max-content;
  max-width: 100%;
  background: transparent;
}
.lte-tabs :deep(.ant-tabs-nav) {
  margin: 0;
}
.lte-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}
/* 圆角画在首尾页签边框上，避免父级裁切后高亮线与外框错开。 */
.lte-tabs :deep(.ant-tabs-nav-list) {
  gap: 0;
}
.lte-tabs :deep(.ant-tabs-tab) {
  box-sizing: border-box;
  flex: 0 0 127px;
  justify-content: center;
  width: 127px;
  height: 32px;
  margin: 0;
  padding: 0 16px;
  border: 1px solid var(--dm-border);
  border-radius: 0;
  background: var(--dm-bg-container);
}
.lte-tabs :deep(.ant-tabs-nav-list > .ant-tabs-tab:first-child) {
  border-radius: 4px 0 0 4px;
}
.lte-tabs :deep(.ant-tabs-nav-list > .ant-tabs-tab:nth-last-child(2)) {
  border-radius: 0 4px 4px 0;
}
.lte-tabs :deep(.ant-tabs-nav .ant-tabs-tab + .ant-tabs-tab) {
  margin: 0 0 0 -1px;
}
.lte-tabs :deep(.ant-tabs-tab-btn) {
  line-height: 30px;
}
/* 分类内容由下方工作区承载，页签只保留切换，不画下划线。 */
.lte-tabs :deep(.ant-tabs-ink-bar),
.lte-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
.lte-tabs :deep(.ant-tabs-tab-active) {
  z-index: 1;
  border-color: var(--dm-primary);
  background: var(--dm-bg-container);
}
.lte-tabs :deep(.ant-tabs-tab-active .ant-tabs-tab-btn) {
  color: var(--dm-primary);
}
/* 图标与文字间距由 gap-8 控制，不叠加 Tabs 的默认 margin。 */
.lte-tabs :deep(.ant-tabs-tab .anticon) {
  margin: 0;
}
.lte-workspace {
  display: grid;
  grid-template-columns: clamp(280px, 26%, 400px) minmax(0, 1fr);
  min-width: 0;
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
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.lte-basic :deep(.ant-form-item) {
  margin-bottom: 0;
  width: 300px;
  max-width: 100%;
}
.lte-basic :deep(.lte-color-field) {
  width: auto;
  min-width: 0;
}
.lte-model-page,
.lte-json {
  min-height: 0;
  overflow-y: auto;
  background: var(--dm-bg-container);
}
.lte-model-content {
  width: 660px;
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
@media (max-width: 760px) {
  .lte-toolbar {
    grid-template-columns: minmax(0, 1fr);
    row-gap: 12px;
  }
  .lte-name,
  .lte-tabs,
  .lte-mode {
    grid-column: 1;
    justify-self: stretch;
  }
  .lte-name-input {
    flex: 1;
    width: auto;
    max-width: none;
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
