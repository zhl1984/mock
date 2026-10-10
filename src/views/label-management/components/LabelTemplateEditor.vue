<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import {
  BranchesOutlined,
  CopyOutlined,
  DeleteOutlined,
  PlusOutlined,
  RightOutlined,
} from "@ant-design/icons-vue";
import { message } from "ant-design-vue";

import {
  cloneEditorData,
  getLabelTemplateEditorData,
  MODEL_OUTPUT_LABEL_OPTIONS,
  parseLabelTemplateEditorJson,
  saveLabelTemplateEditorData,
  type LabelAttributeType,
  type LabelEditorAttribute,
  type LabelEditorAttributeOption,
  type LabelEditorItem,
} from "../editor-model";
import { updateLabelTemplateMock } from "../mock-data";

const props = defineProps<{ templateId: string }>();
const emit = defineEmits<{
  (event: "close"): void;
}>();

const draft = ref(getLabelTemplateEditorData(props.templateId));
const editorMode = ref<"visual" | "json">("visual");
const jsonText = ref("");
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
const modelMatchingExpanded = ref(true);
const collapsedAttributeIds = ref(new Set<string>());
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

const modelMatchingRows = computed(() =>
  draft.value.modelLabelMatches
    .map((match) => ({
      match,
      label: draft.value.labels.find((item) => item.id === match.labelId),
    }))
    .filter(
      (
        item,
      ): item is {
        match: (typeof draft.value.modelLabelMatches)[number];
        label: LabelEditorItem;
      } => Boolean(item.label),
    ),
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

function handleModelMatchingToggle(enabled: boolean): void {
  draft.value.modelMatchingEnabled = enabled;
  if (enabled) {
    ensureModelLabelMatches();
    modelMatchingExpanded.value = true;
  }
}

function toggleModelMatching(): void {
  modelMatchingExpanded.value = !modelMatchingExpanded.value;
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
}

function switchLabelGroup(kind: "label" | "global"): void {
  const source =
    kind === "label" ? draft.value.labels : draft.value.globalLabels;
  const target =
    source.find((item) => item.id === lastSelectedIds[kind]) ?? source[0];
  selectedKind.value = kind;
  selectedId.value = target?.id ?? "";
  if (target) lastSelectedIds[kind] = target.id;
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
    attributes: [],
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
  message.success("复制成功");
}

function deleteItem(kind: "label" | "global", id: string): void {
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

type AttributeTarget = "attributes" | "keypointAttributes";

/** 创建空属性并生成当前草稿内唯一标识。 */
function createEmptyAttribute(target: AttributeTarget): LabelEditorAttribute {
  attributeSequence += 1;
  return {
    id: `${target}-${Date.now()}-${attributeSequence}`,
    displayName: "",
    exportName: "",
    type: "text",
    unit: "",
    readonly: false,
    required: false,
    optionsMultiple: false,
    children: [],
  };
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
  selectedItem.value[target].push(createEmptyAttribute(target));
}

/** 在指定属性后插入一条同级属性，保持顺序新增。 */
function addSiblingAttribute(target: AttributeTarget, id: string): void {
  if (!selectedItem.value) return;
  const attributes = selectedItem.value[target];
  const index = attributes.findIndex((attribute) => attribute.id === id);
  if (index >= 0) attributes.splice(index + 1, 0, createEmptyAttribute(target));
}

/** 为指定属性追加子级选项并自动展开该属性。 */
function addChildAttribute(target: AttributeTarget, id: string): void {
  if (!selectedItem.value) return;
  const attribute = selectedItem.value[target].find((item) => item.id === id);
  if (!attribute) return;
  if (attribute.type !== "enum") return;
  attribute.children ??= [];
  attribute.children.push(createEmptyAttributeOption(target));
  collapsedAttributeIds.value = new Set(
    [...collapsedAttributeIds.value].filter(
      (attributeId) => attributeId !== id,
    ),
  );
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
  collapsedAttributeIds.value = new Set(
    [...collapsedAttributeIds.value].filter((id) => id !== attribute.id),
  );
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

function handleEnumMultipleChange(
  attribute: LabelEditorAttribute,
  enabled: boolean,
): void {
  attribute.optionsMultiple = enabled;
  if (!enabled) {
    const firstDefault = attribute.children.find((option) => option.isDefault);
    attribute.children.forEach((option) => {
      option.isDefault = option.id === firstDefault?.id;
    });
  }
}

/** 切换属性子级选项的展开状态，不改写草稿数据。 */
function toggleAttribute(id: string): void {
  const next = new Set(collapsedAttributeIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  collapsedAttributeIds.value = next;
}

/** 删除属性及其子级选项。 */
function deleteAttribute(target: AttributeTarget, id: string): void {
  if (!selectedItem.value) return;
  selectedItem.value[target] = selectedItem.value[target].filter(
    (attribute) => attribute.id !== id,
  );
  collapsedAttributeIds.value = new Set(
    [...collapsedAttributeIds.value].filter(
      (attributeId) => attributeId !== id,
    ),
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

function save(): void {
  if (editorMode.value === "json") {
    const parsed = parseLabelTemplateEditorJson(jsonText.value);
    if (!parsed) {
      message.error("JSON 内容格式不正确");
      return;
    }
    draft.value = parsed;
  }
  saveLabelTemplateEditorData(props.templateId, draft.value);
  updateLabelTemplateMock(props.templateId, { name: draft.value.name });
  message.success("保存成功");
  emit("close");
}

function attributeTypeName(value: LabelAttributeType): string {
  return (
    attributeTypeOptions.find((item) => item.value === value)?.label ?? "文本"
  );
}
</script>

<template>
  <div class="label-editor-page">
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

    <textarea
      v-if="editorMode === 'json'"
      v-model="jsonText"
      class="label-editor-json"
      spellcheck="false"
    />

    <div v-else class="label-editor-workspace">
      <aside class="label-editor-sidebar">
        <section
          data-editor-section="label-groups"
          class="label-editor-tree-section label-editor-sidebar-section"
        >
          <div
            class="label-editor-group-tabs label-editor-segmented"
            role="tablist"
            aria-label="标签分组"
          >
            <button
              type="button"
              role="tab"
              data-label-group-tab="label"
              :aria-selected="selectedKind === 'label'"
              :class="{ 'is-active': selectedKind === 'label' }"
              @click="switchLabelGroup('label')"
            >
              标签 <span>{{ draft.labels.length }}</span>
            </button>
            <button
              type="button"
              role="tab"
              data-label-group-tab="global"
              :aria-selected="selectedKind === 'global'"
              :class="{ 'is-active': selectedKind === 'global' }"
              @click="switchLabelGroup('global')"
            >
              全局标签 <span>{{ draft.globalLabels.length }}</span>
            </button>
          </div>
          <p class="label-editor-group-description">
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
                <span class="label-editor-row-actions">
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
              v-if="newLabelKind === 'label'"
              class="label-editor-new-row"
              data-new-label="label"
            >
              <input v-model="newLabel.color" type="color" title="标签颜色" />
              <a-input
                v-model:value="newLabel.displayName"
                placeholder="标签名称"
              />
              <a-select v-model:value="newLabel.tool" :options="toolOptions" />
              <a-tooltip
                :title="$t('labelManagement.createLabel.actions.submit')"
              >
                <a-button
                  type="primary"
                  :aria-label="$t('labelManagement.createLabel.actions.submit')"
                  :disabled="!newLabel.displayName.trim()"
                  @click="confirmNewLabel('label')"
                >
                  <template #icon><PlusOutlined /></template>
                </a-button>
              </a-tooltip>
              <a-button type="text" title="取消新增" @click="closeNewLabel"
                ><DeleteOutlined
              /></a-button>
            </div>
            <a-button
              v-else
              block
              class="label-editor-add-button"
              @click="openNewLabel('label')"
            >
              <PlusOutlined /> 新增标签
            </a-button>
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
                <template
                  v-for="attribute in item.attributes"
                  :key="attribute.id"
                >
                  <div class="label-editor-tree-attribute">
                    <RightOutlined
                      :class="{
                        'is-expanded': !collapsedAttributeIds.has(attribute.id),
                      }"
                    />
                    {{ attribute.displayName }}
                    {{ attributeTypeName(attribute.type) }}
                  </div>
                  <div
                    v-for="option in collapsedAttributeIds.has(attribute.id)
                      ? []
                      : attribute.children"
                    :key="option.id"
                    class="label-editor-tree-option"
                  >
                    {{ option.displayName }}
                  </div>
                </template>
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
                  type="primary"
                  :aria-label="$t('labelManagement.createLabel.actions.submit')"
                  :disabled="!newLabel.displayName.trim()"
                  @click="confirmNewLabel('global')"
                >
                  <template #icon><PlusOutlined /></template>
                </a-button>
              </a-tooltip>
              <a-button type="text" title="取消新增" @click="closeNewLabel"
                ><DeleteOutlined
              /></a-button>
            </div>
            <a-button
              v-else
              block
              class="label-editor-add-button"
              @click="openNewLabel('global')"
            >
              <PlusOutlined /> 新增标签
            </a-button>
          </template>
        </section>

        <section
          class="label-editor-model-matching label-editor-sidebar-section"
        >
          <div class="label-editor-model-matching-heading">
            <button
              type="button"
              class="label-editor-section-toggle"
              data-model-matching-toggle
              :aria-expanded="
                draft.modelMatchingEnabled && modelMatchingExpanded
              "
              title="展开或收起匹配模型标签"
              @click="toggleModelMatching"
            >
              <RightOutlined
                :class="{
                  'is-expanded':
                    draft.modelMatchingEnabled && modelMatchingExpanded,
                }"
              />
            </button>
            <strong>匹配模型标签</strong>
            <span>对模型预标注提供标签对应关系</span>
            <a-switch
              data-model-matching-switch
              :checked="draft.modelMatchingEnabled"
              @change="handleModelMatchingToggle"
            />
          </div>
          <div
            v-if="draft.modelMatchingEnabled && modelMatchingExpanded"
            class="label-editor-model-matching-columns"
            aria-hidden="true"
          >
            <span>平台标签</span>
            <span>→</span>
            <span>模型对应标签</span>
          </div>
          <div
            v-if="draft.modelMatchingEnabled && modelMatchingExpanded"
            class="label-editor-model-matching-body"
            data-model-matching-body
          >
            <div
              v-for="{ label, match } in modelMatchingRows"
              :key="match.labelId"
              class="label-editor-model-matching-row"
              data-model-matching-row
            >
              <span class="label-editor-model-matching-label">
                {{ label.displayName }}
              </span>
              <span class="label-editor-model-matching-arrow" aria-hidden="true"
                >→</span
              >
              <a-select
                v-model:value="match.modelLabel"
                class="label-editor-model-matching-select"
                :options="MODEL_OUTPUT_LABEL_OPTIONS"
                allow-clear
                placeholder="请选择模型对应标签"
                aria-label="请选择模型对应标签"
              />
              <a-button
                type="text"
                :data-model-matching-delete="match.labelId"
                title="删除匹配标签"
                @click="deleteModelLabelMatch(match.labelId)"
              >
                <DeleteOutlined />
              </a-button>
            </div>
          </div>
        </section>
      </aside>

      <main class="label-editor-detail">
        <template v-if="selectedItem">
          <div class="label-editor-context-bar">
            <span
              class="label-editor-context-mark"
              :style="{
                borderColor: selectedItem.color,
                backgroundColor: `${selectedItem.color}18`,
              }"
              aria-hidden="true"
            />
            <span class="label-editor-context-kind">
              {{ selectedKind === "global" ? "全局标签" : "标签" }}
            </span>
            <span class="label-editor-context-divider">/</span>
            <strong>{{ selectedItem.displayName }}</strong>
          </div>

          <section class="label-editor-panel">
            <h2>基本信息</h2>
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
              <label v-if="selectedKind === 'label'">
                <span>标签颜色</span>
                <input
                  v-model="selectedItem.color"
                  type="color"
                  class="label-editor-color"
                />
              </label>
            </div>
          </section>

          <section class="label-editor-panel">
            <h2>
              属性信息
              <small>{{
                selectedKind === "global"
                  ? "对整个资源进行分类与更详细的属性描述"
                  : "对标注结果进行分类与更详细的属性描述"
              }}</small>
            </h2>
            <div class="label-editor-attribute-list">
              <div
                v-if="selectedItem.attributes.length"
                class="label-editor-attribute-columns"
                aria-hidden="true"
              >
                <span />
                <span>属性名称</span>
                <span>属性类型</span>
                <span>操作</span>
              </div>
              <template
                v-for="attribute in selectedItem.attributes"
                :key="attribute.id"
              >
                <div
                  class="label-editor-attribute-row"
                  data-attribute-target="attributes"
                  data-attribute-row
                >
                  <a-button
                    type="text"
                    class="label-editor-attribute-toggle"
                    data-toggle-attribute
                    title="展开或收起子级"
                    @click="toggleAttribute(attribute.id)"
                  >
                    <RightOutlined
                      :class="{
                        'is-expanded': !collapsedAttributeIds.has(attribute.id),
                      }"
                    />
                  </a-button>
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
                  <div class="label-editor-attribute-actions">
                    <a-button
                      type="text"
                      data-add-sibling-attribute
                      title="新增同级属性"
                      @click="addSiblingAttribute('attributes', attribute.id)"
                      ><PlusOutlined
                    /></a-button>
                    <a-button
                      v-if="attribute.type === 'enum'"
                      type="text"
                      data-add-child-attribute
                      title="新增枚举项"
                      @click="addChildAttribute('attributes', attribute.id)"
                      ><BranchesOutlined
                    /></a-button>
                    <a-button
                      type="text"
                      danger
                      title="删除属性"
                      @click="deleteAttribute('attributes', attribute.id)"
                      ><DeleteOutlined
                    /></a-button>
                  </div>
                </div>
                <div
                  v-if="!collapsedAttributeIds.has(attribute.id)"
                  class="label-editor-attribute-config"
                  :data-attribute-value-config="attribute.type"
                >
                  <div
                    v-if="attribute.type === 'number'"
                    class="label-editor-value-grid label-editor-value-grid--number"
                  >
                    <label>
                      <span>默认值</span>
                      <a-input-number
                        v-model:value="attribute.defaultValue"
                        placeholder="请输入默认值"
                      />
                    </label>
                    <label>
                      <span>最小值</span>
                      <a-input-number
                        v-model:value="attribute.min"
                        placeholder="请输入最小值"
                      />
                    </label>
                    <label>
                      <span>最大值</span>
                      <a-input-number
                        v-model:value="attribute.max"
                        placeholder="请输入最大值"
                      />
                    </label>
                    <label>
                      <span>单位</span>
                      <a-input
                        v-model:value="attribute.unit"
                        placeholder="例如：mm"
                      />
                    </label>
                  </div>

                  <div
                    v-else-if="attribute.type === 'text'"
                    class="label-editor-value-grid"
                  >
                    <label>
                      <span>默认值</span>
                      <a-input
                        v-model:value="attribute.defaultValue"
                        placeholder="请输入默认值"
                      />
                    </label>
                  </div>

                  <div
                    v-else-if="attribute.type === 'date'"
                    class="label-editor-value-grid"
                  >
                    <label>
                      <span>默认值</span>
                      <a-date-picker
                        v-model:value="attribute.defaultValue"
                        value-format="YYYY-MM-DD"
                        placeholder="请选择默认日期"
                      />
                    </label>
                  </div>

                  <div
                    v-else-if="attribute.type === 'boolean'"
                    class="label-editor-value-grid"
                  >
                    <label>
                      <span>默认值</span>
                      <a-select
                        :value="getBooleanDefaultValue(attribute)"
                        :options="booleanDefaultOptions"
                        allow-clear
                        placeholder="请选择是否"
                        @change="handleBooleanDefaultChange(attribute, $event)"
                      />
                    </label>
                  </div>

                  <template v-else-if="attribute.type === 'enum'">
                    <div class="label-editor-enum-toolbar">
                      <a-button
                        size="small"
                        @click="addChildAttribute('attributes', attribute.id)"
                      >
                        <PlusOutlined /> 添加枚举项
                      </a-button>
                      <label>
                        <span>是否多选</span>
                        <a-switch
                          data-enum-multiple
                          :checked="attribute.optionsMultiple"
                          @change="handleEnumMultipleChange(attribute, $event)"
                        />
                      </label>
                    </div>
                    <div class="label-editor-enum-columns" aria-hidden="true">
                      <span>枚举名称</span>
                      <span>枚举值</span>
                      <span>说明</span>
                      <span>默认</span>
                      <span />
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
                      <a-button
                        type="text"
                        danger
                        title="删除枚举项"
                        @click="
                          deleteAttributeOption(
                            'attributes',
                            attribute.id,
                            option.id,
                          )
                        "
                        ><DeleteOutlined
                      /></a-button>
                    </div>
                  </template>

                  <p
                    v-else-if="attribute.type === 'json'"
                    class="label-editor-json-hint"
                  >
                    JSON 类型由标注端按结构录入，不设置默认值。
                  </p>

                  <div class="label-editor-value-switches">
                    <label v-if="attribute.type !== 'json'">
                      <span>是否只读</span>
                      <a-switch v-model:checked="attribute.readonly" />
                    </label>
                    <label>
                      <span>是否必填</span>
                      <a-switch v-model:checked="attribute.required" />
                    </label>
                  </div>
                </div>
              </template>
            </div>
            <a-button
              dashed
              class="label-editor-attribute-add"
              @click="addAttribute('attributes')"
              ><PlusOutlined /> 新增属性</a-button
            >
          </section>
        </template>
        <div v-else class="label-editor-empty">
          <a-empty description="请选择标签" />
        </div>
      </main>
    </div>

    <footer class="label-editor-footer" data-editor-footer>
      <a-button type="primary" @click="save"><span>确认</span></a-button>
      <a-button @click="emit('close')"><span>取消</span></a-button>
    </footer>
  </div>
</template>

<style scoped lang="less">
.label-editor-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--dm-bg-layout);
}
.label-editor-header {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  flex: 0 0 64px;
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
  width: min(320px, 100%);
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
  display: grid;
  grid-template-columns: 400px minmax(0, 1fr);
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}
.label-editor-sidebar {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 12px;
  overflow: auto;
  padding: 12px;
  border-right: 1px solid var(--dm-border-2);
  background: var(--dm-bg-layout);
}
.label-editor-sidebar-section {
  flex: 0 0 auto;
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.label-editor-tree-section {
  padding: 16px;
}
.label-editor-group-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: -4px 0 0;
  border-bottom: 1px solid var(--dm-border-2);
}
.label-editor-group-tabs button,
.label-editor-group-tabs button:first-child,
.label-editor-group-tabs button:last-child {
  display: flex;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 0;
  padding: 0 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  color: var(--dm-text-2);
  background: transparent;
  font-weight: 500;
}
.label-editor-group-tabs button.is-active {
  border-bottom-color: var(--dm-primary);
  color: var(--dm-primary);
}
.label-editor-group-tabs button span {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 10px;
  color: var(--dm-text-3);
  background: var(--dm-fill-3);
  font-size: 12px;
  line-height: 20px;
}
.label-editor-group-tabs button.is-active span {
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.label-editor-group-description {
  margin: 10px 0 12px;
  color: var(--dm-text-3);
  font-size: 12px;
  line-height: 20px;
}
.label-editor-tree-heading {
  display: grid;
  grid-template-columns: 24px auto minmax(0, 1fr);
  align-items: center;
  gap: 2px 8px;
  margin-bottom: 12px;
}
.label-editor-section-toggle {
  display: grid;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dm-text-2);
  cursor: pointer;
  place-items: center;
}
.label-editor-section-toggle :deep(.anticon),
.label-editor-attribute-toggle :deep(.anticon) {
  transition: transform 0.18s ease;
}
.label-editor-section-toggle :deep(.anticon.is-expanded),
.label-editor-attribute-toggle :deep(.anticon.is-expanded) {
  transform: rotate(90deg);
}
.label-editor-tree-heading strong {
  font-size: 15px;
  line-height: 24px;
}
.label-editor-tree-heading span {
  grid-column: 2 / -1;
  color: var(--dm-text-3);
  font-size: 12px;
  line-height: 20px;
}
.label-editor-tree-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.label-editor-tree-row {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto;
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
.label-editor-color-mark {
  font-size: 20px;
}
.label-editor-row-actions {
  display: flex;
}
.label-editor-sidebar .label-editor-row-actions .ant-btn,
.label-editor-sidebar .label-editor-new-row .ant-btn,
.label-editor-model-matching-row .ant-btn {
  width: 32px;
  height: 32px;
  padding: 0;
}
.label-editor-sidebar .label-editor-row-actions .ant-btn,
.label-editor-sidebar .label-editor-new-row .ant-btn:not(.ant-btn-primary),
.label-editor-model-matching-row .ant-btn {
  color: var(--dm-text);
}
.label-editor-sidebar .label-editor-row-actions .ant-btn:hover,
.label-editor-sidebar
  .label-editor-new-row
  .ant-btn:not(.ant-btn-primary):hover,
.label-editor-model-matching-row .ant-btn:hover {
  color: var(--dm-text);
  background: var(--dm-fill-2);
}
/* 添加按钮保留主题蓝色；未填写名称时仍禁用，以透明度区分可操作状态。 */
.label-editor-sidebar .label-editor-new-row .ant-btn-primary[disabled] {
  border-color: var(--dm-primary);
  background: var(--dm-primary);
  color: var(--dm-text-bg);
  opacity: 0.45;
}
.label-editor-tree-attribute {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: 38px;
  padding: 6px 8px;
  color: var(--dm-text-2);
  font-size: 13px;
}
.label-editor-tree-attribute :deep(.anticon) {
  transition: transform 0.18s ease;
}
.label-editor-tree-attribute :deep(.anticon.is-expanded) {
  transform: rotate(90deg);
}
.label-editor-tree-option {
  margin-left: 70px;
  padding: 6px 8px;
  color: var(--dm-text-3);
  font-size: 13px;
}
.label-editor-add-button {
  min-height: 36px;
  margin-top: 10px;
  border-style: dashed;
}
.label-editor-model-matching {
  padding: 16px;
}
.label-editor-model-matching-heading {
  display: grid;
  grid-template-columns: 24px auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 2px 8px;
}
.label-editor-model-matching-heading strong {
  font-size: 15px;
  line-height: 24px;
}
.label-editor-model-matching-heading > span {
  grid-column: 2 / 4;
  grid-row: 2;
  color: var(--dm-text-3);
  font-size: 12px;
  line-height: 20px;
}
.label-editor-model-matching-heading :deep(.ant-switch) {
  grid-column: 4;
  grid-row: 1 / 3;
}
.label-editor-model-matching-columns {
  display: grid;
  grid-template-columns: minmax(78px, 0.9fr) 24px minmax(140px, 1.5fr) 32px;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
  padding: 0 8px;
  color: var(--dm-text-3);
  font-size: 12px;
}
.label-editor-model-matching-columns span:first-child {
  grid-column: 1;
}
.label-editor-model-matching-columns span:nth-child(2) {
  grid-column: 2;
  text-align: center;
}
.label-editor-model-matching-columns span:nth-child(3) {
  grid-column: 3;
}
.label-editor-model-matching-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
}
.label-editor-model-matching-row {
  display: grid;
  grid-template-columns: minmax(78px, 0.9fr) 24px minmax(140px, 1.5fr) 32px;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 7px 8px;
  border: 1px solid var(--dm-border-2);
  border-radius: 4px;
  background: var(--dm-fill-4);
}
.label-editor-model-matching-label {
  overflow: hidden;
  color: var(--dm-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.label-editor-model-matching-arrow {
  color: var(--dm-primary);
  text-align: center;
}
.label-editor-model-matching-select {
  width: 100%;
}
.label-editor-new-row {
  display: grid;
  grid-template-columns: 34px minmax(90px, 1fr) 96px 32px 32px;
  gap: 8px;
  align-items: center;
  margin-top: 12px;
}
.label-editor-new-row.is-global {
  grid-template-columns: minmax(140px, 1fr) 32px 32px;
}
.label-editor-new-row input[type="color"] {
  width: 34px;
  height: 34px;
  padding: 3px;
  border: 1px solid var(--dm-border-2);
  border-radius: 4px;
}
.label-editor-new-row :deep(.ant-select) {
  width: 100%;
}
.label-editor-detail {
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: auto;
  padding: 12px 16px 16px;
  background: var(--dm-bg-layout);
}
.label-editor-empty {
  display: grid;
  min-height: 0;
  flex: 1 1 auto;
  place-items: center;
}
.label-editor-context-bar {
  position: sticky;
  top: -12px;
  z-index: 2;
  display: flex;
  width: 100%;
  max-width: 1440px;
  min-height: 52px;
  align-items: center;
  gap: 8px;
  margin: 0 auto 12px;
  padding: 0 20px;
  border-bottom: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
.label-editor-context-mark {
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
  border: 2px solid;
  border-radius: 4px;
}
.label-editor-context-kind,
.label-editor-context-divider {
  color: var(--dm-text-3);
  font-size: 13px;
}
.label-editor-context-bar strong {
  color: var(--dm-text);
  font-size: 15px;
}
.label-editor-panel {
  --editor-basic-field-width: calc((100% - 72px) / 4);
  width: 100%;
  max-width: 1440px;
  margin: 0 auto 12px;
  padding: 24px;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.label-editor-panel h2 {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0 0 18px;
  font-size: 17px;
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
  grid-template-columns: repeat(3, var(--editor-basic-field-width));
}
.label-editor-basic-grid label {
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
.label-editor-color {
  width: 38px;
  height: 34px;
  padding: 3px;
  border: 1px solid var(--dm-border-2);
  border-radius: 4px;
}
.label-editor-attribute-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 12px;
}
.label-editor-attribute-columns {
  display: grid;
  grid-template-columns: 28px minmax(220px, calc((100% - 72px) / 3)) 130px auto;
  align-items: center;
  gap: 10px;
  padding: 0 0 2px;
  color: var(--dm-text-3);
  font-size: 12px;
}
.label-editor-attribute-columns span:last-child {
  padding-left: 6px;
}
.label-editor-attribute-row {
  display: grid;
  grid-template-columns: 28px minmax(220px, calc((100% - 72px) / 3)) 130px auto;
  align-items: center;
  gap: 10px;
}
.label-editor-attribute-config {
  margin-left: 38px;
  padding: 14px;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  background: var(--dm-fill-4);
}
.label-editor-value-grid {
  display: grid;
  grid-template-columns: minmax(220px, 360px);
  gap: 12px;
}
.label-editor-value-grid--number {
  grid-template-columns: repeat(4, minmax(140px, 1fr));
}
.label-editor-value-grid label {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 6px;
  color: var(--dm-text-2);
  font-size: 12px;
  font-weight: 600;
}
.label-editor-value-grid :deep(.ant-input-number),
.label-editor-value-grid :deep(.ant-picker),
.label-editor-value-grid :deep(.ant-select) {
  width: 100%;
}
.label-editor-enum-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}
.label-editor-enum-toolbar label,
.label-editor-value-switches label {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--dm-text-2);
  font-size: 13px;
  font-weight: 600;
}
.label-editor-enum-columns,
.label-editor-attribute-option {
  display: grid;
  grid-template-columns:
    minmax(140px, 1fr) minmax(140px, 1fr) minmax(160px, 1.2fr)
    90px 32px;
  align-items: center;
  gap: 10px;
}
.label-editor-enum-columns {
  margin-bottom: 6px;
  padding: 0 1px;
  color: var(--dm-text-3);
  font-size: 12px;
}
.label-editor-attribute-option + .label-editor-attribute-option {
  margin-top: 8px;
}
.label-editor-option-indent {
  height: 1px;
}
.label-editor-json-hint {
  margin: 0;
  color: var(--dm-text-3);
  font-size: 13px;
}
.label-editor-value-switches {
  display: flex;
  gap: 40px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--dm-border-2);
}
.label-editor-attribute-toggle {
  width: 28px;
  height: 32px;
  padding: 0;
}
.label-editor-attribute-actions {
  display: flex;
  align-items: center;
}
.label-editor-attribute-actions :deep(.ant-btn) {
  width: 32px;
  padding: 0;
}
.label-editor-attribute-add {
  width: 66.6667%;
}
.label-editor-json {
  flex: 1 1 auto;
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
  flex: 0 0 65px;
  align-items: center;
  gap: 8px;
  padding: 0 24px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
.label-editor-footer :deep(.ant-btn) {
  width: 92px;
  min-width: 92px;
  height: 38px;
}
@media (width <= 900px) {
  .label-editor-header {
    grid-template-columns: 1fr;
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
  .label-editor-workspace {
    display: block;
    overflow: auto;
  }
  .label-editor-sidebar {
    overflow: visible;
    border-right: 0;
    border-bottom: 1px solid var(--dm-border-2);
  }
  .label-editor-detail {
    overflow: visible;
  }
  .label-editor-basic-grid {
    grid-template-columns: 1fr;
  }
  .label-editor-attribute-row,
  .label-editor-attribute-option,
  .label-editor-enum-columns,
  .label-editor-attribute-columns {
    grid-template-columns: 1fr;
  }
  .label-editor-attribute-columns {
    display: none;
  }
  .label-editor-option-indent {
    display: none;
  }
  .label-editor-value-grid--number {
    grid-template-columns: 1fr;
  }
  .label-editor-new-row,
  .label-editor-new-row.is-global {
    grid-template-columns: 1fr;
  }
  .label-editor-model-matching-row {
    grid-template-columns: 1fr 24px 32px;
  }
  .label-editor-model-matching-label {
    grid-column: 1;
  }
  .label-editor-model-matching-arrow {
    grid-column: 2;
  }
  .label-editor-model-matching-select {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .label-editor-attribute-add {
    width: 100%;
  }
}
</style>
