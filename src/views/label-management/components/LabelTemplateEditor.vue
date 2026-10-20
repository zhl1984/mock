<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import {
  CheckOutlined,
  CopyOutlined,
  DeleteOutlined,
  GlobalOutlined,
  PlusOutlined,
  RightOutlined,
  RobotOutlined,
  TagOutlined,
} from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";

import DmAppFormPageShell from "@/components/Form/FormPageShell.vue";
import LabelColorPicker from "./LabelColorPicker.vue";

import { checkModelLabelMatchingAuthorizationMock } from "@/api/label-template-editor";
import {
  cloneEditorData,
  createDefaultLabelAttribute,
  getLabelTemplateEditorData,
  MODEL_OUTPUT_LABEL_OPTIONS,
  parseLabelTemplateEditorJson,
  saveLabelTemplateEditorData,
  type LabelAttributeType,
  type LabelEditorAttribute,
  type LabelEditorAttributeOption,
  type LabelEditorItem,
  type LabelTemplateEditorData,
} from "../editor-model";

const props = defineProps<{ templateId: string }>();
const emit = defineEmits<{
  (event: "close"): void;
}>();
const { t } = useI18n();

const loadFailed = ref(false);
const loading = ref(true);
const saving = ref(false);
const draft = ref<LabelTemplateEditorData>({
  name: "",
  labels: [],
  globalLabels: [],
  modelMatchingEnabled: false,
  modelLabelMatches: [],
});
/** 文件加载完成后同步标签选择；错误时保留文件并禁用提交。 */
async function loadDraft(): Promise<void> {
  try {
    draft.value = await getLabelTemplateEditorData(props.templateId);
    const selectedLabel =
      draft.value.labels.find((item) => item.id === "truck") ??
      draft.value.labels[0];
    selectedId.value =
      selectedLabel?.id ?? draft.value.globalLabels[0]?.id ?? "";
    lastSelectedIds.label = selectedLabel?.id ?? "";
    lastSelectedIds.global = draft.value.globalLabels[0]?.id ?? "";
    expandedAttributeId.value = selectedLabel?.attributes[0]?.id ?? null;
    loadFailed.value = false;
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
}
/** 重新挂载编辑器，让标签选择与属性状态随已修复的存储一起初始化。 */
function handleReload(): void {
  window.location.reload();
}
const editorMode = ref<"visual" | "json">("visual");
const jsonText = ref("");
const activeLabelTab = ref<"label" | "global" | "model">("label");
const selectedKind = ref<"label" | "global">("label");
const selectedId = ref(
  draft.value.labels.find((item) => item.id === "truck")?.id ??
    draft.value.labels[0]?.id ??
    draft.value.globalLabels[0]?.id ??
    "",
);
const lastSelectedIds = reactive<Record<"label" | "global", string>>({
  label:
    draft.value.labels.find((item) => item.id === "truck")?.id ??
    draft.value.labels[0]?.id ??
    "",
  global: draft.value.globalLabels[0]?.id ?? "",
});
const newLabelKind = ref<"label" | "global" | null>(null);
const modelMatchingChecking = ref(false);
const expandedAttributeId = ref<string | null>(
  draft.value.labels.find((item) => item.id === selectedId.value)?.attributes[0]
    ?.id ?? null,
);
onMounted(loadDraft);
let attributeSequence = 0;
const newLabel = reactive({
  displayName: "",
  color: "#662af5",
  tool: "rectangle",
});

const toolOptions = [
  { value: "rectangle", label: "矩形框" },
  { value: "cuboid", label: "立体框" },
  { value: "polygon", label: "多边形" },
  { value: "line", label: "线段" },
  { value: "skeleton", label: "骨骼点" },
  { value: "point", label: "点" },
];
const attributeTypeOptions: Array<{
  value: LabelAttributeType;
  label: string;
}> = [
  { value: "number", label: "数值" },
  { value: "text", label: "文本" },
  { value: "date", label: "日期" },
  { value: "boolean", label: "布尔" },
  { value: "enum", label: "枚举" },
  { value: "json", label: "JSON" },
];
const booleanDefaultOptions = [
  { value: "true", label: "是" },
  { value: "false", label: "否" },
];

const selectedItem = computed<LabelEditorItem | undefined>(() => {
  const source =
    selectedKind.value === "label"
      ? draft.value.labels
      : draft.value.globalLabels;
  return source.find((item) => item.id === selectedId.value);
});

// 枚举属性共用独立多选列，其他类型保留空单元格以对齐表头。
const hasEnumAttributes = computed(
  () =>
    selectedItem.value?.attributes.some(
      (attribute) => attribute.type === "enum",
    ) ?? false,
);
const attributeListClass = computed(() => ({
  "label-editor-attribute-list--enum": hasEnumAttributes.value,
}));

/** 为全部自定义标签生成独立映射行，其他标签占用的模型输出保持置灰。 */
const modelLabelRows = computed(() =>
  draft.value.labels.map((item) => {
    const match = draft.value.modelLabelMatches.find(
      (entry) => entry.labelId === item.id,
    );
    return {
      id: item.id,
      displayName: item.displayName,
      modelLabel: match?.modelLabel,
      options: MODEL_OUTPUT_LABEL_OPTIONS.map((option) => {
        const usedMatch = draft.value.modelLabelMatches.find(
          (entry) =>
            entry.labelId !== item.id && entry.modelLabel === option.value,
        );
        const usedLabel = usedMatch
          ? draft.value.labels.find((label) => label.id === usedMatch.labelId)
          : undefined;
        return {
          ...option,
          disabled: Boolean(usedLabel),
          label: usedLabel
            ? `${option.label}（已匹配：${usedLabel.displayName}）`
            : option.label,
        };
      }),
    };
  }),
);

function ensureModelLabelMatches(): void {
  const existingIds = new Set(
    draft.value.modelLabelMatches.map((match) => match.labelId),
  );
  draft.value.labels.forEach((item) => {
    if (!existingIds.has(item.id)) {
      draft.value.modelLabelMatches.push({
        labelId: item.id,
        modelLabel: undefined,
      });
    }
  });
}

/** 通过页面 Mock 校验授权，通过后才允许开启模型标签配置。 */
async function enableModelMatching(): Promise<void> {
  modelMatchingChecking.value = true;
  try {
    const authorized = await checkModelLabelMatchingAuthorizationMock();
    if (!authorized) {
      Modal.warning({
        title: t("labelManagement.editor.modelMatching.unauthorized.title"),
        content: t("labelManagement.editor.modelMatching.unauthorized.content"),
        okText: t("labelManagement.editor.modelMatching.unauthorized.confirm"),
      });
      return;
    }
    ensureModelLabelMatches();
    draft.value.modelMatchingEnabled = true;
  } catch {
    message.error(t("common.mockLoadFailed"));
  } finally {
    modelMatchingChecking.value = false;
  }
}

/** 开启前校验授权，关闭前确认并保留已配置的映射数据。 */
function handleModelMatchingToggle(enabled: boolean): void {
  if (enabled) {
    void enableModelMatching();
    return;
  }
  Modal.confirm({
    title: t("labelManagement.editor.modelMatching.disable.title"),
    content: t("labelManagement.editor.modelMatching.disable.content"),
    okText: t("labelManagement.editor.modelMatching.disable.confirm"),
    cancelText: "取消",
    onOk: () => {
      draft.value.modelMatchingEnabled = false;
    },
  });
}

function deleteModelLabelMatch(labelId: string): void {
  draft.value.modelLabelMatches = draft.value.modelLabelMatches.filter(
    (match) => match.labelId !== labelId,
  );
}

function selectItem(kind: "label" | "global", id: string): void {
  selectedKind.value = kind;
  selectedId.value = id;
  lastSelectedIds[kind] = id;
  const source =
    kind === "label" ? draft.value.labels : draft.value.globalLabels;
  expandedAttributeId.value =
    source.find((item) => item.id === id)?.attributes[0]?.id ?? null;
}

/** 顶部页签切换展示职责，模型页签沿用自定义标签选择但不启用匹配。 */
function switchLabelGroup(tab: "label" | "global" | "model"): void {
  activeLabelTab.value = tab;
  const kind = tab === "global" ? "global" : "label";
  const source =
    kind === "label" ? draft.value.labels : draft.value.globalLabels;
  const target =
    source.find((item) => item.id === lastSelectedIds[kind]) ?? source[0];
  if (target) selectItem(kind, target.id);
  else {
    selectedKind.value = kind;
    selectedId.value = "";
    expandedAttributeId.value = null;
  }
  newLabelKind.value = null;
}

function openNewLabel(kind: "label" | "global"): void {
  newLabelKind.value = kind;
  newLabel.displayName = "";
  newLabel.color = "#662af5";
  newLabel.tool = "rectangle";
}

function closeNewLabel(): void {
  newLabelKind.value = null;
}

/** 创建标签时提供一条可删除的默认文本属性，方便首次配置。 */
function confirmNewLabel(kind: "label" | "global"): void {
  const displayName = newLabel.displayName.trim();
  if (!displayName) return;
  const source =
    kind === "label" ? draft.value.labels : draft.value.globalLabels;
  const id = `${kind}-${Date.now()}-${source.length + 1}`;
  source.push({
    id,
    displayName,
    exportName: displayName,
    color: newLabel.color,
    tool: kind === "label" ? newLabel.tool : undefined,
    attributes: [createEmptyAttribute("attributes")],
    keypointAttributes: [],
    constraintMode: "range",
    constraints: {
      length: ["", ""],
      width: ["", ""],
      area: ["", ""],
      points: ["", ""],
    },
  });
  if (kind === "label" && draft.value.modelMatchingEnabled) {
    draft.value.modelLabelMatches.push({ labelId: id, modelLabel: undefined });
  }
  selectItem(kind, id);
  closeNewLabel();
}

function copyItem(kind: "label" | "global", item: LabelEditorItem): void {
  const source =
    kind === "label" ? draft.value.labels : draft.value.globalLabels;
  const baseId = `${item.id}-copy`;
  let id = baseId;
  let suffix = 2;
  while (source.some((candidate) => candidate.id === id)) {
    id = `${baseId}-${suffix}`;
    suffix += 1;
  }
  source.push({
    ...cloneEditorData({ name: "", labels: [item], globalLabels: [] })
      .labels[0],
    id,
  });
  if (kind === "label" && draft.value.modelMatchingEnabled) {
    draft.value.modelLabelMatches.push({ labelId: id, modelLabel: undefined });
  }
  message.success("复制成功");
}

/** 执行标签删除并选中同组内的相邻项。 */
function removeItem(kind: "label" | "global", id: string): void {
  const source =
    kind === "label" ? draft.value.labels : draft.value.globalLabels;
  const index = source.findIndex((item) => item.id === id);
  if (index < 0) return;
  source.splice(index, 1);
  if (kind === "label") deleteModelLabelMatch(id);
  if (selectedKind.value === kind && selectedId.value === id) {
    const fallback = source[index] ?? source[index - 1];
    if (fallback) {
      selectItem(kind, fallback.id);
    } else {
      const other =
        kind === "label" ? draft.value.globalLabels[0] : draft.value.labels[0];
      const otherKind = kind === "label" ? "global" : "label";
      if (other) selectItem(otherKind, other.id);
      else selectedId.value = "";
    }
  }
}

/** 已匹配模型的普通标签需确认后才同步解除映射并删除。 */
function deleteItem(kind: "label" | "global", id: string): void {
  const hasMatch =
    kind === "label" &&
    draft.value.modelLabelMatches.some(
      (match) => match.labelId === id && Boolean(match.modelLabel),
    );
  if (!hasMatch) {
    removeItem(kind, id);
    return;
  }
  Modal.confirm({
    title: t("labelManagement.editor.modelMatching.deleteMatched.title"),
    content: t("labelManagement.editor.modelMatching.deleteMatched.content"),
    okText: t("labelManagement.editor.modelMatching.deleteMatched.confirm"),
    cancelText: "取消",
    okType: "danger",
    onOk: () => removeItem(kind, id),
  });
}

type AttributeTarget = "attributes" | "keypointAttributes";

/** 创建空属性并生成当前草稿内唯一标识。 */
function createEmptyAttribute(target: AttributeTarget): LabelEditorAttribute {
  attributeSequence += 1;
  return createDefaultLabelAttribute(
    `${target}-${Date.now()}-${attributeSequence}`,
  );
}

/** 创建空的属性子级选项，默认不选中。 */
function createEmptyAttributeOption(
  target: AttributeTarget,
): LabelEditorAttributeOption {
  attributeSequence += 1;
  return {
    id: `${target}-option-${Date.now()}-${attributeSequence}`,
    displayName: "",
    exportName: "",
    value: "",
    description: "",
    isDefault: false,
  };
}

/** 在当前属性列表末尾新增一条根属性。 */
function addAttribute(target: AttributeTarget): void {
  if (!selectedItem.value) return;
  const attribute = createEmptyAttribute(target);
  selectedItem.value[target].push(attribute);
  expandedAttributeId.value = attribute.id;
}

/** 为指定属性追加子级选项并自动展开该属性。 */
function addChildAttribute(target: AttributeTarget, id: string): void {
  if (!selectedItem.value) return;
  const attribute = selectedItem.value[target].find((item) => item.id === id);
  if (!attribute) return;
  if (attribute.type !== "enum") return;
  attribute.children ??= [];
  attribute.children.push(createEmptyAttributeOption(target));
  expandedAttributeId.value = id;
}

function isLabelAttributeType(value: unknown): value is LabelAttributeType {
  return ["number", "text", "date", "boolean", "enum", "json"].includes(
    String(value),
  );
}

function handleAttributeTypeChange(
  attribute: LabelEditorAttribute,
  value: unknown,
): void {
  if (!isLabelAttributeType(value) || attribute.type === value) return;
  attribute.type = value;
  attribute.defaultValue = undefined;
  attribute.min = undefined;
  attribute.max = undefined;
  attribute.unit = "";
  attribute.optionsMultiple = false;
  attribute.children =
    value === "enum" ? [createEmptyAttributeOption("attributes")] : [];
  if (value === "json") attribute.readonly = false;
  expandedAttributeId.value = attribute.id;
}

function getBooleanDefaultValue(
  attribute: LabelEditorAttribute,
): "true" | "false" | undefined {
  return typeof attribute.defaultValue === "boolean"
    ? (String(attribute.defaultValue) as "true" | "false")
    : undefined;
}

function handleBooleanDefaultChange(
  attribute: LabelEditorAttribute,
  value: unknown,
): void {
  attribute.defaultValue =
    value === "true" ? true : value === "false" ? false : undefined;
}

/** 是否多选列切换枚举模式；回到单选时仅保留顺序最前的默认项。 */
function handleEnumMultipleChange(
  attribute: LabelEditorAttribute,
  enabled: boolean,
): void {
  attribute.optionsMultiple = enabled;
  // 多选可以保留多个默认项，单选必须恢复唯一默认值。
  if (!enabled) {
    const firstDefault = attribute.children.find((option) => option.isDefault);
    attribute.children.forEach((option) => {
      option.isDefault = option.id === firstDefault?.id;
    });
  }
}

/** 展开当前属性并收起其他项，再次点击则收起当前项。 */
function toggleAttribute(id: string): void {
  expandedAttributeId.value = expandedAttributeId.value === id ? null : id;
}

/** 为右侧折叠按钮提供与当前展开状态一致的操作提示。 */
function getAttributeToggleLabel(id: string): string {
  return t(
    expandedAttributeId.value === id
      ? "labelManagement.editor.attributeActions.collapse"
      : "labelManagement.editor.attributeActions.expand",
  );
}

/** 删除属性及子级选项，允许清空列表并关闭已删除属性的展开配置。 */
function deleteAttribute(target: AttributeTarget, id: string): void {
  if (!selectedItem.value) return;
  selectedItem.value[target] = selectedItem.value[target].filter(
    (attribute) => attribute.id !== id,
  );
  if (expandedAttributeId.value === id) expandedAttributeId.value = null;
}

/** 按标签 ID 更新对应映射，新增标签在首次配置时补齐映射记录。 */
function handleModelLabelChange(labelId: string, value: unknown): void {
  ensureModelLabelMatches();
  const match = draft.value.modelLabelMatches.find(
    (entry) => entry.labelId === labelId,
  );
  if (match) {
    match.modelLabel = typeof value === "string" ? value : undefined;
  }
}

/** 判断普通标签是否已配置模型标签，用于左侧轻量状态提示。 */
function hasModelLabelMatch(labelId: string): boolean {
  return draft.value.modelLabelMatches.some(
    (match) => match.labelId === labelId && Boolean(match.modelLabel),
  );
}

/** 删除指定属性下的一条子级选项。 */
function deleteAttributeOption(
  target: AttributeTarget,
  attributeId: string,
  optionId: string,
): void {
  if (!selectedItem.value) return;
  const attribute = selectedItem.value[target].find(
    (item) => item.id === attributeId,
  );
  if (!attribute) return;
  attribute.children = attribute.children.filter(
    (option) => option.id !== optionId,
  );
}

/** 设置属性的唯一默认选项，并取消同级其他默认值。 */
function setDefaultAttributeOption(
  target: AttributeTarget,
  attributeId: string,
  optionId: string,
): void {
  if (!selectedItem.value) return;
  const attribute = selectedItem.value[target].find(
    (item) => item.id === attributeId,
  );
  if (!attribute) return;
  if (attribute.optionsMultiple) {
    const option = attribute.children.find((item) => item.id === optionId);
    if (option) option.isDefault = !option.isDefault;
    return;
  }
  attribute.children.forEach((option) => {
    option.isDefault = option.id === optionId;
  });
}

function syncItemExportName(item: LabelEditorItem): void {
  item.exportName = item.displayName.trim();
}

function syncAttributeExportName(attribute: LabelEditorAttribute): void {
  attribute.exportName = attribute.displayName.trim();
}

function syncOptionExportName(option: LabelEditorAttributeOption): void {
  option.exportName = option.value.trim();
}

function switchMode(mode: "visual" | "json"): void {
  if (mode === "json") {
    jsonText.value = JSON.stringify(draft.value, null, 2);
    editorMode.value = "json";
    return;
  }
  const parsed = parseLabelTemplateEditorJson(jsonText.value);
  if (!parsed) {
    message.error("JSON 内容格式不正确");
    return;
  }
  draft.value = parsed;
  editorMode.value = "visual";
}

/** 拦截 JSON 模式可能绕过下拉禁用状态产生的重复模型标签。 */
function hasDuplicateModelLabelMatches(): boolean {
  const selectedModelLabels = draft.value.modelLabelMatches
    .map((match) => match.modelLabel)
    .filter((modelLabel): modelLabel is string => Boolean(modelLabel));
  return new Set(selectedModelLabels).size !== selectedModelLabels.length;
}

/** 验证后保存完整编辑数据；失败保留草稿，不发出关闭或成功通知。 */
async function save(): Promise<void> {
  if (loading.value || loadFailed.value || saving.value) return;
  if (editorMode.value === "json") {
    const parsed = parseLabelTemplateEditorJson(jsonText.value);
    if (!parsed) {
      message.error("JSON 内容格式不正确");
      return;
    }
    draft.value = parsed;
  }
  if (hasDuplicateModelLabelMatches()) {
    message.error(t("labelManagement.editor.modelMatching.duplicate"));
    return;
  }
  saving.value = true;
  try {
    await saveLabelTemplateEditorData(props.templateId, draft.value);
  } catch {
    saving.value = false;
    message.error(t("common.mockSaveFailed"));
    return;
  }
  saving.value = false;
  message.success("保存成功");
  emit("close");
}
</script>

<template>
  <a-spin v-if="loading" />
  <main v-else-if="loadFailed" class="label-editor-shell pd-24">
    <p role="alert">{{ t("common.mockLoadFailed") }}</p>
    <a-button @click="handleReload">{{ t("common.mockReload") }}</a-button>
  </main>
  <DmAppFormPageShell v-else class="label-editor-shell">
    <header class="label-editor-header">
      <a-input
        v-model:value="draft.name"
        data-template-name
        class="label-editor-template-name"
        aria-label="标签模版名称"
      />
      <div class="label-editor-mode label-editor-segmented" role="tablist">
        <button
          type="button"
          :class="{ 'is-active': editorMode === 'visual' }"
          @click="switchMode('visual')"
        >
          编辑模式
        </button>
        <button
          type="button"
          :class="{ 'is-active': editorMode === 'json' }"
          @click="switchMode('json')"
        >
          JSON模式
        </button>
      </div>
      <div class="label-editor-header-spacer" aria-hidden="true" />
    </header>

    <nav
      v-if="editorMode === 'visual'"
      class="label-editor-group-tabs"
      role="tablist"
      aria-labelledby="label-editor-category-title"
      aria-orientation="vertical"
    >
      <h2
        id="label-editor-category-title"
        class="label-editor-category-title font-md"
      >
        {{ $t("labelManagement.editor.labelCategory") }}
      </h2>
      <button
        type="button"
        role="tab"
        data-label-group-tab="label"
        :aria-selected="activeLabelTab === 'label'"
        :class="{ 'is-active': activeLabelTab === 'label' }"
        @click="switchLabelGroup('label')"
      >
        <TagOutlined aria-hidden="true" />
        <span class="label-editor-group-text">{{
          $t("labelManagement.editor.tabs.custom")
        }}</span>
      </button>
      <button
        type="button"
        role="tab"
        data-label-group-tab="global"
        :aria-selected="activeLabelTab === 'global'"
        :class="{ 'is-active': activeLabelTab === 'global' }"
        @click="switchLabelGroup('global')"
      >
        <GlobalOutlined aria-hidden="true" />
        <span class="label-editor-group-text">{{
          $t("labelManagement.editor.tabs.global")
        }}</span>
      </button>
      <button
        type="button"
        role="tab"
        data-label-group-tab="model"
        :aria-selected="activeLabelTab === 'model'"
        :class="{ 'is-active': activeLabelTab === 'model' }"
        @click="switchLabelGroup('model')"
      >
        <RobotOutlined aria-hidden="true" />
        <span class="label-editor-group-text">{{
          $t("labelManagement.editor.tabs.model")
        }}</span>
      </button>
    </nav>

    <textarea
      v-if="editorMode === 'json'"
      v-model="jsonText"
      class="label-editor-json"
      spellcheck="false"
    />

    <div
      v-else
      class="label-editor-workspace"
      :class="{ 'label-editor-workspace--model': activeLabelTab === 'model' }"
    >
      <aside v-if="activeLabelTab !== 'model'" class="label-editor-sidebar">
        <section
          data-editor-section="label-groups"
          class="label-editor-tree-section label-editor-sidebar-section"
        >
          <div class="label-editor-section-heading label-editor-tree-heading">
            <h2 class="label-editor-tree-title font-md">
              {{ $t("labelManagement.editor.labelGroup") }}
              <span>{{
                selectedKind === "label"
                  ? draft.labels.length
                  : draft.globalLabels.length
              }}</span>
            </h2>
            <a-button
              v-if="activeLabelTab !== 'model' && !newLabelKind"
              type="link"
              class="label-editor-add-button"
              @click="openNewLabel(selectedKind)"
            >
              {{ $t("labelManagement.createLabel.actions.submit") }}
            </a-button>
          </div>
          <p
            v-if="activeLabelTab === 'model'"
            class="label-editor-group-description"
          >
            {{ $t("labelManagement.editor.modelMatching.selectHint") }}
          </p>
          <p v-else class="label-editor-group-description">
            {{
              selectedKind === "label"
                ? "对标注结果进行分类与描述"
                : "对整个资源进行分类与描述"
            }}
          </p>

          <template v-if="selectedKind === 'label'">
            <div class="label-editor-tree-list">
              <button
                v-for="item in draft.labels"
                :key="item.id"
                type="button"
                class="label-editor-tree-row"
                :class="{ 'is-selected': selectedId === item.id }"
                :data-label-row="item.id"
                @click="selectItem('label', item.id)"
              >
                <span
                  class="label-editor-color-mark"
                  :style="{ color: item.color }"
                  >□</span
                >
                <span class="label-editor-tree-name">{{
                  item.displayName
                }}</span>
                <span
                  v-if="hasModelLabelMatch(item.id)"
                  class="label-editor-match-status"
                  >{{
                    $t("labelManagement.editor.modelMatching.matched")
                  }}</span
                >
                <span
                  v-if="activeLabelTab !== 'model'"
                  class="label-editor-row-actions"
                >
                  <a-button
                    type="text"
                    size="small"
                    :data-copy-label="item.id"
                    title="复制标签"
                    @click.stop="copyItem('label', item)"
                    ><CopyOutlined
                  /></a-button>
                  <a-button
                    type="text"
                    size="small"
                    :data-delete-label="item.id"
                    title="删除标签"
                    @click.stop="deleteItem('label', item.id)"
                    ><DeleteOutlined
                  /></a-button>
                </span>
              </button>
            </div>
            <div
              v-if="activeLabelTab !== 'model' && newLabelKind === 'label'"
              class="label-editor-new-row"
              data-new-label="label"
            >
              <input v-model="newLabel.color" type="color" title="标签颜色" />
              <a-input
                v-model:value="newLabel.displayName"
                placeholder="标签名称"
              />
              <a-tooltip
                :title="$t('labelManagement.createLabel.actions.submit')"
              >
                <a-button
                  type="text"
                  class="label-editor-confirm-add"
                  :aria-label="$t('labelManagement.createLabel.actions.submit')"
                  :disabled="!newLabel.displayName.trim()"
                  @click="confirmNewLabel('label')"
                >
                  <template #icon><CheckOutlined /></template>
                </a-button>
              </a-tooltip>
              <a-button type="text" title="取消新增" @click="closeNewLabel"
                ><DeleteOutlined
              /></a-button>
            </div>
          </template>

          <template v-else>
            <div class="label-editor-tree-list">
              <div v-for="item in draft.globalLabels" :key="item.id">
                <button
                  type="button"
                  class="label-editor-tree-row"
                  :class="{ 'is-selected': selectedId === item.id }"
                  :data-global-label-row="item.id"
                  @click="selectItem('global', item.id)"
                >
                  <span
                    class="label-editor-color-mark"
                    :style="{ color: item.color }"
                    >◆</span
                  >
                  <span class="label-editor-tree-name">{{
                    item.displayName
                  }}</span>
                  <span class="label-editor-row-actions">
                    <a-button
                      type="text"
                      size="small"
                      title="复制全局标签"
                      @click.stop="copyItem('global', item)"
                      ><CopyOutlined
                    /></a-button>
                    <a-button
                      type="text"
                      size="small"
                      :data-delete-global-label="item.id"
                      title="删除全局标签"
                      @click.stop="deleteItem('global', item.id)"
                      ><DeleteOutlined
                    /></a-button>
                  </span>
                </button>
              </div>
            </div>
            <div
              v-if="newLabelKind === 'global'"
              class="label-editor-new-row is-global"
              data-new-label="global"
            >
              <a-input
                v-model:value="newLabel.displayName"
                placeholder="标签名称"
              />
              <a-tooltip
                :title="$t('labelManagement.createLabel.actions.submit')"
              >
                <a-button
                  type="text"
                  class="label-editor-confirm-add"
                  :aria-label="$t('labelManagement.createLabel.actions.submit')"
                  :disabled="!newLabel.displayName.trim()"
                  @click="confirmNewLabel('global')"
                >
                  <template #icon><CheckOutlined /></template>
                </a-button>
              </a-tooltip>
              <a-button type="text" title="取消新增" @click="closeNewLabel"
                ><DeleteOutlined
              /></a-button>
            </div>
          </template>
        </section>
      </aside>

      <main class="label-editor-detail">
        <section
          v-if="activeLabelTab === 'model'"
          class="label-editor-panel label-editor-model-matching"
        >
          <div class="label-editor-model-matching-heading">
            <div>
              <strong>{{
                $t("labelManagement.editor.modelMatching.title")
              }}</strong>
              <span>{{
                $t("labelManagement.editor.modelMatching.description")
              }}</span>
            </div>
            <a-switch
              data-model-matching-switch
              :checked="draft.modelMatchingEnabled"
              :loading="modelMatchingChecking"
              @change="handleModelMatchingToggle"
            />
          </div>
          <template v-if="draft.modelMatchingEnabled && modelLabelRows.length">
            <div
              v-for="item in modelLabelRows"
              :key="item.id"
              :data-model-label-row="item.id"
              class="label-editor-model-matching-detail"
              data-model-matching-detail
            >
              <div class="label-editor-model-matching-platform">
                <span>{{
                  $t("labelManagement.editor.modelMatching.currentLabel")
                }}</span>
                <strong>{{ item.displayName }}</strong>
              </div>
              <span class="label-editor-model-matching-arrow" aria-hidden="true"
                >→</span
              >
              <label>
                <span>{{
                  $t("labelManagement.editor.modelMatching.modelLabel")
                }}</span>
                <a-select
                  :value="item.modelLabel"
                  class="label-editor-model-matching-select"
                  :options="item.options"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  :placeholder="
                    $t('labelManagement.editor.modelMatching.placeholder')
                  "
                  :aria-label="
                    $t('labelManagement.editor.modelMatching.placeholder')
                  "
                  @change="handleModelLabelChange(item.id, $event)"
                />
              </label>
            </div>
          </template>
          <p
            v-else-if="!draft.modelMatchingEnabled"
            class="label-editor-model-matching-hint"
          >
            {{ $t("labelManagement.editor.modelMatching.disabledHint") }}
          </p>
          <a-empty
            v-else
            description="请选择标签"
            class="label-editor-model-matching-hint"
          />
        </section>
        <template v-else-if="selectedItem">
          <section class="label-editor-panel">
            <h2 class="font-md">基本信息</h2>
            <div
              class="label-editor-basic-grid label-editor-basic-grid--aligned"
            >
              <label>
                <span><b>*</b> 标签名称</span>
                <a-input
                  v-model:value="selectedItem.displayName"
                  class="label-editor-basic-name-input"
                  @input="syncItemExportName(selectedItem)"
                />
              </label>
              <label v-if="selectedKind === 'label'">
                <span><b>*</b> 标注工具</span>
                <a-select
                  v-model:value="selectedItem.tool"
                  :options="toolOptions"
                />
              </label>
              <div
                v-if="selectedKind === 'label'"
                class="label-editor-color-field"
              >
                <span>{{ $t("labelManagement.editor.colors.label") }}</span>
                <LabelColorPicker
                  :key="selectedItem.id"
                  v-model:value="selectedItem.color"
                />
              </div>
            </div>
          </section>

          <section class="label-editor-panel">
            <div class="label-editor-section-heading">
              <h2 class="font-md">
                属性信息
                <small>{{
                  selectedKind === "global"
                    ? "对整个资源进行分类与更详细的属性描述"
                    : "对标注结果进行分类与更详细的属性描述"
                }}</small>
              </h2>
            </div>
            <div
              class="label-editor-attribute-list"
              :class="attributeListClass"
            >
              <div
                class="label-editor-attribute-columns font-base font-bold"
                aria-hidden="true"
              >
                <span>属性名称</span>
                <span>属性类型</span>
                <span>{{
                  $t("labelManagement.property.fields.required")
                }}</span>
                <span v-if="hasEnumAttributes">{{
                  $t("labelManagement.property.fields.multiple")
                }}</span>
                <span>操作</span>
              </div>
              <div
                v-for="attribute in selectedItem.attributes"
                :key="attribute.id"
                class="label-editor-attribute-item"
              >
                <div
                  class="label-editor-attribute-row"
                  data-attribute-target="attributes"
                  data-attribute-row
                >
                  <a-input
                    v-model:value="attribute.displayName"
                    class="label-editor-attribute-display-name"
                    placeholder="属性名称"
                    @input="syncAttributeExportName(attribute)"
                  />
                  <a-select
                    :value="attribute.type"
                    class="label-editor-attribute-type"
                    :options="attributeTypeOptions"
                    @change="handleAttributeTypeChange(attribute, $event)"
                  />
                  <div class="label-editor-attribute-flags">
                    <div
                      class="label-editor-attribute-required items-center gap-6"
                    >
                      <a-switch
                        v-model:checked="attribute.required"
                        :aria-label="
                          $t('labelManagement.property.fields.required')
                        "
                      />
                      <span>{{
                        $t(
                          attribute.required
                            ? "labelManagement.property.boolean.yes"
                            : "labelManagement.property.boolean.no",
                        )
                      }}</span>
                    </div>
                  </div>
                  <div
                    v-if="hasEnumAttributes"
                    class="label-editor-attribute-multiple"
                    :class="{
                      'label-editor-attribute-multiple--empty':
                        attribute.type !== 'enum',
                    }"
                  >
                    <div
                      v-if="attribute.type === 'enum'"
                      class="items-center gap-6"
                    >
                      <a-switch
                        data-enum-multiple
                        :aria-label="
                          $t('labelManagement.property.fields.multiple')
                        "
                        :checked="attribute.optionsMultiple"
                        @update:checked="
                          handleEnumMultipleChange(attribute, $event)
                        "
                      />
                      <span>{{
                        $t(
                          attribute.optionsMultiple
                            ? "labelManagement.property.boolean.yes"
                            : "labelManagement.property.boolean.no",
                        )
                      }}</span>
                    </div>
                  </div>
                  <div class="label-editor-attribute-actions">
                    <a-tooltip
                      :title="
                        $t('labelManagement.editor.attributeActions.delete')
                      "
                    >
                      <a-button
                        type="text"
                        danger
                        :aria-label="
                          $t('labelManagement.editor.attributeActions.delete')
                        "
                        @click="deleteAttribute('attributes', attribute.id)"
                        ><DeleteOutlined
                      /></a-button>
                    </a-tooltip>
                    <a-tooltip :title="getAttributeToggleLabel(attribute.id)">
                      <a-button
                        type="text"
                        class="label-editor-attribute-toggle"
                        data-toggle-attribute
                        :aria-label="getAttributeToggleLabel(attribute.id)"
                        :aria-expanded="expandedAttributeId === attribute.id"
                        @click="toggleAttribute(attribute.id)"
                      >
                        <RightOutlined
                          :class="{
                            'is-expanded': expandedAttributeId === attribute.id,
                          }"
                        />
                      </a-button>
                    </a-tooltip>
                  </div>
                </div>
                <div
                  v-if="expandedAttributeId === attribute.id"
                  class="label-editor-attribute-config"
                  :data-attribute-value-config="attribute.type"
                >
                  <div
                    v-if="attribute.type === 'number'"
                    class="label-editor-value-grid items-center gap-12"
                  >
                    <label class="label-editor-value-field items-center gap-8">
                      <span class="font-sm">{{
                        $t("labelManagement.property.fields.defaultValue")
                      }}</span>
                      <a-input-number
                        v-model:value="attribute.defaultValue"
                        class="label-editor-default-value"
                        :aria-label="
                          $t('labelManagement.property.fields.defaultValue')
                        "
                        :placeholder="
                          $t('labelManagement.property.fields.defaultValue')
                        "
                      />
                    </label>
                    <label class="label-editor-value-field items-center gap-8">
                      <span class="font-sm">{{
                        $t("labelManagement.property.fields.min")
                      }}</span>
                      <a-input-number
                        v-model:value="attribute.min"
                        :aria-label="$t('labelManagement.property.fields.min')"
                        :placeholder="$t('labelManagement.property.fields.min')"
                      />
                    </label>
                    <label class="label-editor-value-field items-center gap-8">
                      <span class="font-sm">{{
                        $t("labelManagement.property.fields.max")
                      }}</span>
                      <a-input-number
                        v-model:value="attribute.max"
                        :aria-label="$t('labelManagement.property.fields.max')"
                        :placeholder="$t('labelManagement.property.fields.max')"
                      />
                    </label>
                    <label class="label-editor-value-field items-center gap-8">
                      <span class="font-sm">{{
                        $t("labelManagement.property.fields.unit")
                      }}</span>
                      <a-input
                        v-model:value="attribute.unit"
                        :aria-label="$t('labelManagement.property.fields.unit')"
                        :placeholder="
                          $t('labelManagement.editor.unitPlaceholder')
                        "
                      />
                    </label>
                  </div>

                  <div
                    v-else-if="attribute.type === 'text'"
                    class="label-editor-value-grid items-center gap-12"
                  >
                    <label class="label-editor-value-field items-center gap-8">
                      <span class="font-sm">{{
                        $t("labelManagement.property.fields.defaultValue")
                      }}</span>
                      <a-input
                        v-model:value="attribute.defaultValue"
                        class="label-editor-default-value"
                        :aria-label="
                          $t('labelManagement.property.fields.defaultValue')
                        "
                        :placeholder="
                          $t('labelManagement.property.fields.defaultValue')
                        "
                      />
                    </label>
                  </div>

                  <div
                    v-else-if="attribute.type === 'date'"
                    class="label-editor-value-grid items-center gap-12"
                  >
                    <label class="label-editor-value-field items-center gap-8">
                      <span class="font-sm">{{
                        $t("labelManagement.property.fields.defaultValue")
                      }}</span>
                      <a-date-picker
                        v-model:value="attribute.defaultValue"
                        class="label-editor-default-value"
                        value-format="YYYY-MM-DD"
                        :aria-label="
                          $t('labelManagement.property.fields.defaultValue')
                        "
                        :placeholder="
                          $t('labelManagement.editor.defaultDatePlaceholder')
                        "
                      />
                    </label>
                  </div>

                  <div
                    v-else-if="attribute.type === 'boolean'"
                    class="label-editor-value-grid items-center gap-12"
                  >
                    <label class="label-editor-value-field items-center gap-8">
                      <span class="font-sm">{{
                        $t("labelManagement.property.fields.defaultValue")
                      }}</span>
                      <a-select
                        :value="getBooleanDefaultValue(attribute)"
                        class="label-editor-default-value"
                        :options="booleanDefaultOptions"
                        allow-clear
                        :aria-label="
                          $t('labelManagement.property.fields.defaultValue')
                        "
                        :placeholder="
                          $t('labelManagement.property.fields.defaultValue')
                        "
                        @change="handleBooleanDefaultChange(attribute, $event)"
                      />
                    </label>
                  </div>

                  <template v-else-if="attribute.type === 'enum'">
                    <div
                      v-if="!attribute.children.length"
                      class="label-editor-enum-empty"
                    >
                      <a-tooltip
                        :title="
                          $t(
                            'labelManagement.editor.attributeActions.addOption',
                          )
                        "
                      >
                        <a-button
                          type="text"
                          :aria-label="
                            $t(
                              'labelManagement.editor.attributeActions.addOption',
                            )
                          "
                          @click="addChildAttribute('attributes', attribute.id)"
                          ><PlusOutlined
                        /></a-button>
                      </a-tooltip>
                    </div>
                    <div
                      v-for="option in attribute.children"
                      :key="option.id"
                      class="label-editor-attribute-option"
                      data-attribute-target="attributes"
                      data-attribute-option
                    >
                      <a-input
                        v-model:value="option.displayName"
                        placeholder="枚举名称"
                      />
                      <a-input
                        v-model:value="option.value"
                        placeholder="枚举值"
                        @input="syncOptionExportName(option)"
                      />
                      <a-input
                        v-model:value="option.description"
                        placeholder="说明"
                      />
                      <a-checkbox
                        v-if="attribute.optionsMultiple"
                        data-enum-default
                        :checked="option.isDefault"
                        @change="
                          setDefaultAttributeOption(
                            'attributes',
                            attribute.id,
                            option.id,
                          )
                        "
                        >默认</a-checkbox
                      >
                      <a-radio
                        v-else
                        data-enum-default
                        :checked="option.isDefault"
                        @change="
                          setDefaultAttributeOption(
                            'attributes',
                            attribute.id,
                            option.id,
                          )
                        "
                        >默认</a-radio
                      >
                      <div class="label-editor-attribute-actions">
                        <a-tooltip
                          :title="
                            $t(
                              'labelManagement.editor.attributeActions.addOption',
                            )
                          "
                        >
                          <a-button
                            type="text"
                            :aria-label="
                              $t(
                                'labelManagement.editor.attributeActions.addOption',
                              )
                            "
                            @click="
                              addChildAttribute('attributes', attribute.id)
                            "
                            ><PlusOutlined
                          /></a-button>
                        </a-tooltip>
                        <a-tooltip
                          :title="
                            $t(
                              'labelManagement.editor.attributeActions.deleteOption',
                            )
                          "
                        >
                          <a-button
                            type="text"
                            danger
                            :aria-label="
                              $t(
                                'labelManagement.editor.attributeActions.deleteOption',
                              )
                            "
                            @click="
                              deleteAttributeOption(
                                'attributes',
                                attribute.id,
                                option.id,
                              )
                            "
                            ><DeleteOutlined
                          /></a-button>
                        </a-tooltip>
                      </div>
                    </div>
                  </template>

                  <p
                    v-else-if="attribute.type === 'json'"
                    class="label-editor-json-hint"
                  >
                    JSON 类型由标注端按结构录入，不设置默认值。
                  </p>
                </div>
              </div>
              <a-button
                type="text"
                block
                class="label-editor-attribute-add"
                @click="addAttribute('attributes')"
              >
                <template #icon><PlusOutlined /></template>
                {{ $t("labelManagement.editor.addAttribute") }}
              </a-button>
            </div>
          </section>
        </template>
        <div v-else class="label-editor-empty">
          <a-empty description="请选择标签" />
        </div>
      </main>
    </div>
    <template #actions>
      <footer class="label-editor-footer" data-editor-footer>
        <a-button type="primary" :loading="saving" @click="save"
          ><span>确认</span></a-button
        >
        <a-button @click="emit('close')"><span>取消</span></a-button>
      </footer>
    </template>
  </DmAppFormPageShell>
</template>

<style scoped lang="less">
/* 复用二级表单壳，取消卡片内层留白，让工具栏、工作区和操作栏连续相接。 */
.label-editor-shell {
  --editor-field-width: 286px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.label-editor-shell :deep(.afp-body) {
  overflow: hidden;
}
.label-editor-shell :deep(.afp-card) {
  height: 100%;
  border-radius: 0;
}
.label-editor-shell :deep(.afp-card > .ant-card-body) {
  padding: 0;
  /* 顶部跨列，分组导航与标签、属性编辑区并排且分别保留滚动空间。 */
  display: grid;
  grid-template-columns: 160px minmax(0, 1fr);
  grid-template-rows: 64px minmax(0, 1fr);
  height: 100%;
  min-height: 0;
  /* 标题、滚动工作区与操作栏共用完整圆角外框。 */
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
/* 工作区负责内部滚动，路由外框只承担裁切。 */
.label-editor-page.main-layout__page {
  overflow: hidden;
  background: var(--dm-bg-container);
}
/* Ant Card 的 clearfix 伪元素不能成为 Grid 子项，否则会将跨列工具栏推到末行。 */
.label-editor-shell :deep(.afp-card > .ant-card-body::before),
.label-editor-shell :deep(.afp-card > .ant-card-body::after) {
  display: none;
}
.label-editor-header {
  grid-column: 1 / -1;
  grid-row: 1;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 16px;
  padding: 0 20px;
  border-bottom: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
.label-editor-mode {
  display: flex;
  align-items: center;
  justify-content: center;
}
.label-editor-template-name {
  width: var(--editor-field-width);
  max-width: 100%;
}
.label-editor-segmented {
  display: inline-flex;
  align-items: stretch;
}
.label-editor-segmented button {
  min-height: 34px;
  padding: 0 16px;
  border: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
  color: var(--dm-text);
  cursor: pointer;
}
.label-editor-segmented button:first-child {
  border-radius: 4px 0 0 4px;
}
.label-editor-segmented button:last-child {
  margin-left: -1px;
  border-radius: 0 4px 4px 0;
}
.label-editor-segmented button.is-active {
  z-index: 1;
  border-color: var(--dm-primary);
  color: var(--dm-primary);
}
.label-editor-workspace {
  grid-column: 2;
  grid-row: 2;
  display: grid;
  grid-template-columns: 420px minmax(0, 1fr);
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.label-editor-workspace--model {
  grid-template-columns: minmax(0, 1fr);
}
.label-editor-sidebar {
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: hidden;
  border-right: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
.label-editor-sidebar-section {
  flex: 0 0 auto;
  overflow: hidden;
  background: var(--dm-bg-container);
}
.label-editor-tree-section {
  display: flex;
  min-height: 0;
  flex: 1 1 auto;
  flex-direction: column;
  padding: 20px;
}
.label-editor-group-tabs {
  grid-column: 1;
  grid-row: 2;
  display: flex;
  min-height: 0;
  flex-direction: column;
  gap: 4px;
  padding: 20px;
  border-right: 1px solid var(--dm-border-2);
  overflow-y: auto;
  background: var(--dm-bg-container);
}
.label-editor-category-title {
  flex: 0 0 auto;
  margin: 0 0 12px;
  color: var(--dm-text);
  font-weight: 600;
  line-height: 24px;
}
.label-editor-group-tabs button {
  display: flex;
  flex: 0 0 44px;
  min-width: 0;
  min-height: 44px;
  align-items: center;
  justify-content: flex-start;
  gap: 12px;
  margin: 0;
  padding: 0 6px;
  border: 0;
  border-radius: 4px;
  color: var(--dm-text);
  background: transparent;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}
.label-editor-group-tabs button.is-active {
  color: var(--dm-primary);
  background: var(--dm-fill-3);
}
.label-editor-tree-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
}
.label-editor-tree-title span {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 10px;
  color: var(--dm-text-3);
  background: var(--dm-fill-3);
  font-size: 12px;
  line-height: 20px;
}
.label-editor-group-description {
  margin: 16px 0;
  color: var(--dm-text-3);
  font-size: 12px;
  line-height: 20px;
}
.label-editor-attribute-toggle :deep(.anticon) {
  transition: transform 0.18s ease;
}
.label-editor-attribute-toggle :deep(.anticon.is-expanded) {
  transform: rotate(90deg);
}
.label-editor-tree-list {
  display: flex;
  min-height: 0;
  flex-direction: column;
  flex: 1 1 auto;
  gap: 6px;
  overflow-y: auto;
}
.label-editor-tree-row {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto auto;
  align-items: center;
  min-height: 42px;
  gap: 8px;
  width: 100%;
  padding: 4px 8px 4px 10px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: var(--dm-text);
  cursor: pointer;
  text-align: left;
  transition:
    border-color 0.16s ease,
    background-color 0.16s ease;
}
.label-editor-tree-row:hover {
  background: var(--dm-fill-2);
}
.label-editor-tree-row.is-selected {
  border-color: var(--dm-primary-border);
  background: var(--dm-primary-bg);
  color: var(--dm-primary);
}
.label-editor-tree-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.label-editor-match-status {
  padding: 1px 6px;
  border: 1px solid var(--dm-primary-border);
  border-radius: 3px;
  background: var(--dm-primary-bg);
  color: var(--dm-primary);
  font-size: 12px;
  line-height: 20px;
  white-space: nowrap;
}
.label-editor-color-mark {
  font-size: 20px;
}
.label-editor-row-actions {
  display: flex;
}
.label-editor-sidebar .label-editor-row-actions .ant-btn,
.label-editor-sidebar .label-editor-new-row .ant-btn {
  width: 32px;
  height: 32px;
  padding: 0;
}
.label-editor-sidebar .label-editor-row-actions .ant-btn,
.label-editor-sidebar .label-editor-new-row .ant-btn:not(.ant-btn-primary) {
  color: var(--dm-text);
}
.label-editor-sidebar .label-editor-row-actions .ant-btn:hover,
.label-editor-sidebar
  .label-editor-new-row
  .ant-btn:not(.ant-btn-primary):hover {
  color: var(--dm-text);
  background: var(--dm-fill-2);
}
/* 确认按钮与取消按钮共用文字按钮背景，仅用绿色区分确认动作。 */
.label-editor-sidebar .label-editor-new-row .ant-btn.label-editor-confirm-add,
.label-editor-sidebar
  .label-editor-new-row
  .ant-btn.label-editor-confirm-add:hover {
  color: var(--dm-success);
}
.label-editor-sidebar
  .label-editor-new-row
  .label-editor-confirm-add[disabled] {
  opacity: 0.45;
}
.label-editor-add-button {
  flex: 0 0 auto;
  height: 24px;
  padding: 0;
}
.label-editor-panel.label-editor-model-matching {
  max-width: none;
  padding: 20px;
}
.label-editor-model-matching-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  max-width: calc(2 * var(--editor-field-width) + 86px);
}
.label-editor-model-matching-hint {
  margin: 24px 0 0;
  color: var(--dm-text-3);
}
.label-editor-model-matching-heading > div {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}
.label-editor-model-matching-heading strong {
  font-size: 15px;
  line-height: 24px;
}
.label-editor-model-matching-heading span {
  color: var(--dm-text-3);
  font-size: 12px;
  line-height: 20px;
}
.label-editor-model-matching-heading :deep(.ant-switch) {
  flex: 0 0 auto;
}
.label-editor-model-matching-arrow {
  display: grid;
  height: 32px;
  place-items: center;
  color: var(--dm-primary);
  text-align: center;
}
.label-editor-model-matching-select {
  width: 100%;
}
.label-editor-new-row {
  display: grid;
  grid-template-columns: 34px minmax(0, var(--editor-field-width)) 32px 32px;
  gap: 4px;
  align-items: center;
  margin-top: 12px;
}
.label-editor-new-row :deep(.ant-input) {
  width: var(--editor-field-width);
  max-width: 100%;
}
.label-editor-new-row.is-global {
  grid-template-columns: minmax(0, var(--editor-field-width)) 32px 32px;
}
.label-editor-new-row input[type="color"] {
  width: 34px;
  height: 34px;
  padding: 3px;
  border: 1px solid var(--dm-border-2);
  border-radius: 4px;
}
.label-editor-detail {
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: auto;
  background: var(--dm-bg-container);
}
.label-editor-empty {
  display: grid;
  min-height: 0;
  flex: 1 1 auto;
  place-items: center;
}
.label-editor-panel {
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
  padding: 20px;
  background: var(--dm-bg-container);
}
.label-editor-panel h2 {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0 0 16px;
}
.label-editor-panel + .label-editor-panel {
  padding-top: 0;
}
.label-editor-section-heading {
  display: flex;
  align-items: center;
  gap: 16px;
}
.label-editor-panel .label-editor-section-heading {
  margin-bottom: 16px;
}
.label-editor-panel .label-editor-section-heading h2 {
  margin-bottom: 0;
}
.label-editor-tree-heading {
  justify-content: space-between;
}
.label-editor-panel h2 small {
  margin-left: 0;
  color: var(--dm-text-3);
  font-size: 13px;
  font-weight: 400;
}
.label-editor-basic-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px 24px;
}
.label-editor-basic-grid--aligned {
  /* 颜色组需要完整一列，空间不足时整体换行，避免挤压或横向溢出。 */
  grid-template-columns: repeat(
    auto-fit,
    minmax(min(100%, var(--editor-field-width)), var(--editor-field-width))
  );
}
.label-editor-basic-grid label,
.label-editor-color-field {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 8px;
  font-weight: 600;
}
.label-editor-basic-grid b {
  color: #ff4d4f;
}
.label-editor-basic-grid :deep(.ant-select) {
  width: 100%;
}
.label-editor-model-matching-detail {
  display: grid;
  /* 两个参数列与基本信息等宽，末尾保留列间距及颜色控件的宽度。 */
  grid-template-columns: var(--editor-field-width) 24px var(
      --editor-field-width
    );
  width: calc(2 * var(--editor-field-width) + 86px);
  max-width: 100%;
  align-items: end;
  gap: 0;
  margin-top: 20px;
  padding: 16px 0;
  border-radius: 4px;
  background: var(--dm-fill-4);
  box-shadow: inset 0 0 0 1px var(--dm-border-2);
}
.label-editor-model-matching-platform,
.label-editor-model-matching-detail label {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 6px;
}
.label-editor-model-matching-platform span,
.label-editor-model-matching-detail label > span {
  color: var(--dm-text-3);
  font-size: 12px;
}
.label-editor-model-matching-platform {
  padding-left: 16px;
}
.label-editor-model-matching-platform strong {
  overflow: hidden;
  color: var(--dm-text);
  font-size: 14px;
  line-height: 32px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.label-editor-attribute-list {
  --attribute-grid-columns: minmax(120px, 400px) minmax(130px, 200px) 100px
    112px;
  display: flex;
  flex-direction: column;
  margin-bottom: 12px;
  /* 表头与属性行共用外边框，行间使用分隔线组成连续列表。 */
  overflow: hidden;
  border: 1px solid var(--dm-border);
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.label-editor-attribute-list--enum {
  --attribute-grid-columns: minmax(120px, 400px) minmax(130px, 200px) 100px
    100px 112px;
}
.label-editor-attribute-item {
  overflow-x: auto;
}
.label-editor-attribute-add.ant-btn {
  height: 40px;
  border-top: 1px dashed var(--dm-border);
  border-radius: 0;
}
.label-editor-attribute-item + .label-editor-attribute-item {
  border-top: 1px solid var(--dm-border-2);
}
.label-editor-attribute-columns,
.label-editor-attribute-row {
  display: grid;
  grid-template-columns: var(--attribute-grid-columns);
  align-items: center;
  /* 主行控件适度加宽，剩余空间均分给可见列间距。 */
  justify-content: space-between;
  gap: 10px;
}
.label-editor-attribute-columns {
  min-height: 48px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--dm-border-2);
  background: var(--dm-fill-4);
  color: var(--dm-text);
}
.label-editor-attribute-row {
  min-height: 78px;
  padding: 20px 16px;
}
.label-editor-attribute-flags {
  display: flex;
  flex-wrap: wrap;
  min-height: 22px;
  align-items: center;
  gap: 4px;
  row-gap: 2px;
  white-space: nowrap;
}
.label-editor-attribute-multiple {
  min-width: 0;
  white-space: nowrap;
}
.label-editor-attribute-config {
  margin: 0;
  padding: 14px 16px;
  overflow-x: auto;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-fill-4);
}
/* 标题与控件不压缩换行，空间不足时由展开区承接横向滚动。 */
.label-editor-value-field {
  flex: 0 0 auto;
  white-space: nowrap;
  color: var(--dm-text-2);
}
.label-editor-value-grid :deep(.ant-input-number),
.label-editor-value-grid :deep(.ant-picker),
.label-editor-value-grid :deep(.ant-select),
.label-editor-value-grid :deep(.ant-input) {
  width: 130px;
  flex-shrink: 0;
}
/* 默认值控件与属性类型选择框保持同宽。 */
.label-editor-value-grid .label-editor-default-value {
  width: 130px;
  max-width: 100%;
}
.label-editor-attribute-option {
  display: grid;
  /* 空间不足时收窄输入列，保留默认选择及行内操作的可见空间。 */
  grid-template-columns:
    repeat(3, minmax(100px, var(--editor-field-width)))
    90px 72px;
  align-items: center;
  gap: 10px;
}
.label-editor-attribute-option + .label-editor-attribute-option {
  margin-top: 8px;
}
/* 行内加号和删除按钮保持相同点击区域，图标在悬停背景内居中。 */
.label-editor-enum-empty :deep(.ant-btn),
.label-editor-attribute-actions :deep(.ant-btn) {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.label-editor-option-indent {
  height: 1px;
}
.label-editor-json-hint {
  margin: 0;
  color: var(--dm-text-3);
  font-size: 13px;
}
.label-editor-attribute-toggle {
  width: 32px;
  height: 32px;
  padding: 0;
}
.label-editor-attribute-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.label-editor-json {
  grid-column: 1 / -1;
  grid-row: 2;
  min-width: 0;
  min-height: 0;
  padding: 24px;
  border: 0;
  resize: none;
  outline: none;
  background: #111827;
  color: #d1fae5;
  font:
    13px/1.6 SFMono-Regular,
    Consolas,
    monospace;
}
.label-editor-footer {
  display: flex;
  align-items: center;
  gap: 8px;
}
.label-editor-footer :deep(.ant-btn) {
  width: 92px;
  min-width: 92px;
  height: 38px;
}
@media (width <= 900px) {
  .label-editor-shell :deep(.afp-card > .ant-card-body) {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto minmax(0, 1fr);
  }
  .label-editor-header {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
    padding: 10px 16px;
  }
  .label-editor-header-spacer {
    display: none;
  }
  .label-editor-mode {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  /* 窄屏分组导航移到工具栏下方，保证列表和颜色控件仍有可操作宽度。 */
  .label-editor-group-tabs {
    grid-row: 2;
    flex-direction: row;
    flex-wrap: wrap;
    padding: 8px 16px;
    border-right: 0;
    border-bottom: 1px solid var(--dm-border-2);
  }
  .label-editor-group-tabs button {
    flex: 1 0 auto;
    padding: 0 8px;
  }
  .label-editor-category-title {
    flex-basis: 100%;
    margin-bottom: 8px;
  }
  .label-editor-workspace {
    grid-column: 1;
    grid-row: 3;
    display: block;
    overflow: auto;
  }
  .label-editor-sidebar {
    overflow: visible;
    border-right: 0;
    border-bottom: 1px solid var(--dm-border-2);
  }
  .label-editor-json {
    grid-row: 2 / -1;
  }
  .label-editor-detail {
    overflow: visible;
  }
  .label-editor-basic-grid {
    grid-template-columns: minmax(0, var(--editor-field-width));
  }
  .label-editor-attribute-option,
  .label-editor-attribute-columns {
    grid-template-columns: minmax(0, var(--editor-field-width));
  }
  .label-editor-attribute-row {
    grid-template-columns: minmax(0, 400px);
  }
  .label-editor-attribute-multiple--empty {
    display: none;
  }
  .label-editor-attribute-columns {
    display: none;
  }
  .label-editor-attribute-actions {
    justify-self: end;
  }
  .label-editor-option-indent {
    display: none;
  }
  .label-editor-model-matching-detail {
    grid-template-columns: minmax(0, var(--editor-field-width));
    width: calc(var(--editor-field-width) + 32px);
    gap: 12px;
    padding: 16px;
  }
  .label-editor-model-matching-platform {
    padding-left: 0;
  }
  .label-editor-model-matching-arrow {
    display: none;
  }
  .label-editor-attribute-type {
    width: 200px;
    max-width: 100%;
  }
}
</style>
