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
  type ConstraintMode,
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
const newLabelKind = ref<"label" | "global" | null>(null);
const labelsExpanded = ref(true);
const globalLabelsExpanded = ref(true);
const modelMatchingExpanded = ref(true);
const collapsedAttributeIds = ref(new Set<string>());
let attributeSequence = 0;
const newLabel = reactive({
  displayName: "",
  exportName: "",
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
type ConstraintKey = keyof LabelEditorItem["constraints"];
type AdvancedConstraintField = {
  key: ConstraintKey;
  label: string;
  unit: "px" | "个";
};
const attributeTypeOptions: Array<{
  value: LabelAttributeType;
  label: string;
}> = [
  { value: "single", label: "单选" },
  { value: "multiple", label: "多选" },
  { value: "input", label: "输入" },
];

const selectedItem = computed<LabelEditorItem | undefined>(() => {
  const source =
    selectedKind.value === "label"
      ? draft.value.labels
      : draft.value.globalLabels;
  return source.find((item) => item.id === selectedId.value);
});

const advancedConstraintFields = computed<AdvancedConstraintField[]>(() => {
  const tool = selectedItem.value?.tool;
  if (tool === "rectangle") {
    return [
      { key: "length", label: "长度", unit: "px" },
      { key: "width", label: "宽度", unit: "px" },
      { key: "area", label: "面积", unit: "px" },
    ];
  }
  if (tool === "polygon") {
    return [
      { key: "area", label: "面积", unit: "px" },
      { key: "points", label: "点数", unit: "个" },
    ];
  }
  if (tool === "line") {
    return [
      { key: "length", label: "长度", unit: "px" },
      { key: "points", label: "点数", unit: "个" },
    ];
  }
  if (tool === "skeleton") {
    return [{ key: "points", label: "点数", unit: "个" }];
  }
  return [];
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
}

function openNewLabel(kind: "label" | "global"): void {
  newLabelKind.value = kind;
  newLabel.displayName = "";
  newLabel.exportName = "";
  newLabel.color = "#662af5";
  newLabel.tool = "rectangle";
}

function closeNewLabel(): void {
  newLabelKind.value = null;
}

function confirmNewLabel(kind: "label" | "global"): void {
  const displayName = newLabel.displayName.trim();
  const exportName = newLabel.exportName.trim();
  if (!displayName || !exportName) return;
  const source =
    kind === "label" ? draft.value.labels : draft.value.globalLabels;
  const id = `${kind}-${Date.now()}-${source.length + 1}`;
  source.push({
    id,
    displayName,
    exportName,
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
      selectedId.value = fallback.id;
    } else {
      const other =
        kind === "label" ? draft.value.globalLabels[0] : draft.value.labels[0];
      selectedKind.value = kind === "label" ? "global" : "label";
      selectedId.value = other?.id ?? "";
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
    type: "single",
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
  attribute.children ??= [];
  attribute.children.push(createEmptyAttributeOption(target));
  collapsedAttributeIds.value = new Set(
    [...collapsedAttributeIds.value].filter(
      (attributeId) => attributeId !== id,
    ),
  );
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
  attribute?.children.forEach((option) => {
    option.isDefault = option.id === optionId;
  });
}

/** 切换左侧标签或全局标签分组的展开状态。 */
function toggleSection(section: "labels" | "global"): void {
  if (section === "labels") labelsExpanded.value = !labelsExpanded.value;
  else globalLabelsExpanded.value = !globalLabelsExpanded.value;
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

function setConstraintMode(mode: ConstraintMode): void {
  if (selectedItem.value) selectedItem.value.constraintMode = mode;
}

function attributeTypeName(value: LabelAttributeType): string {
  return (
    attributeTypeOptions.find((item) => item.value === value)?.label ?? "单选"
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
        <section data-editor-section="labels" class="label-editor-tree-section">
          <div class="label-editor-tree-heading">
            <button
              type="button"
              class="label-editor-section-toggle"
              data-section-toggle
              :aria-expanded="labelsExpanded"
              title="展开或收起标签"
              @click="toggleSection('labels')"
            >
              <RightOutlined :class="{ 'is-expanded': labelsExpanded }" />
            </button>
            <strong>标签 ({{ draft.labels.length }})</strong>
            <span>对标注结果进行分类与描述</span>
          </div>
          <div v-if="labelsExpanded" class="label-editor-tree-list">
            <button
              v-for="item in draft.labels"
              :key="item.id"
              type="button"
              class="label-editor-tree-row"
              :class="{
                'is-selected':
                  selectedKind === 'label' && selectedId === item.id,
              }"
              :data-label-row="item.id"
              @click="selectItem('label', item.id)"
            >
              <span
                class="label-editor-color-mark"
                :style="{ color: item.color }"
                >□</span
              >
              <span>{{ item.displayName }}</span>
              <small>{{ item.exportName }}</small>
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
          <template v-if="labelsExpanded">
            <div
              v-if="newLabelKind === 'label'"
              class="label-editor-new-row"
              data-new-label="label"
            >
              <input v-model="newLabel.color" type="color" title="标签颜色" />
              <a-input
                v-model:value="newLabel.displayName"
                placeholder="标签显示名称"
              />
              <a-input
                v-model:value="newLabel.exportName"
                placeholder="标签导出名称"
              />
              <a-select v-model:value="newLabel.tool" :options="toolOptions" />
              <a-button
                type="primary"
                :disabled="
                  !newLabel.displayName.trim() || !newLabel.exportName.trim()
                "
                @click="confirmNewLabel('label')"
                >添加</a-button
              >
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
        </section>

        <section data-editor-section="global" class="label-editor-tree-section">
          <div class="label-editor-tree-heading">
            <button
              type="button"
              class="label-editor-section-toggle"
              data-section-toggle
              :aria-expanded="globalLabelsExpanded"
              title="展开或收起全局标签"
              @click="toggleSection('global')"
            >
              <RightOutlined :class="{ 'is-expanded': globalLabelsExpanded }" />
            </button>
            <strong>全局标签</strong>
            <span>对整个资源进行分类与描述</span>
          </div>
          <div v-if="globalLabelsExpanded" class="label-editor-tree-list">
            <div v-for="item in draft.globalLabels" :key="item.id">
              <button
                type="button"
                class="label-editor-tree-row"
                :class="{
                  'is-selected':
                    selectedKind === 'global' && selectedId === item.id,
                }"
                :data-global-label-row="item.id"
                @click="selectItem('global', item.id)"
              >
                <span
                  class="label-editor-color-mark"
                  :style="{ color: item.color }"
                  >◆</span
                >
                <span>{{ item.displayName }}</span>
                <small>{{ item.exportName }}</small>
                <span class="label-editor-row-actions">
                  <a-button
                    type="text"
                    size="small"
                    @click.stop="copyItem('global', item)"
                    ><CopyOutlined
                  /></a-button>
                  <a-button
                    type="text"
                    size="small"
                    :data-delete-global-label="item.id"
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
                  {{ attribute.displayName }} {{ attribute.exportName }}
                  {{ attributeTypeName(attribute.type) }}
                </div>
                <div
                  v-for="option in collapsedAttributeIds.has(attribute.id)
                    ? []
                    : attribute.children"
                  :key="option.id"
                  class="label-editor-tree-option"
                >
                  {{ option.displayName }} {{ option.exportName }}
                </div>
              </template>
            </div>
          </div>
          <template v-if="globalLabelsExpanded">
            <div
              v-if="newLabelKind === 'global'"
              class="label-editor-new-row is-global"
              data-new-label="global"
            >
              <a-input
                v-model:value="newLabel.displayName"
                placeholder="标签显示名称"
              />
              <a-input
                v-model:value="newLabel.exportName"
                placeholder="标签导出名称"
              />
              <a-button
                type="primary"
                :disabled="
                  !newLabel.displayName.trim() || !newLabel.exportName.trim()
                "
                @click="confirmNewLabel('global')"
                >添加</a-button
              >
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

        <section class="label-editor-model-matching">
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
          <div class="label-editor-model-matching-columns" aria-hidden="true">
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
          <section class="label-editor-panel">
            <h2>基本信息</h2>
            <div
              class="label-editor-basic-grid label-editor-basic-grid--aligned"
            >
              <label>
                <span><b>*</b> 标签显示名称</span>
                <a-input
                  v-model:value="selectedItem.displayName"
                  class="label-editor-basic-name-input"
                />
              </label>
              <label>
                <span><b>*</b> 标签导出名称</span>
                <a-input v-model:value="selectedItem.exportName" />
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
                    placeholder="属性显示名称"
                  />
                  <a-input
                    v-model:value="attribute.exportName"
                    class="label-editor-attribute-export-name"
                    placeholder="属性导出名称"
                  />
                  <a-select
                    v-model:value="attribute.type"
                    :options="attributeTypeOptions"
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
                      type="text"
                      data-add-child-attribute
                      title="新增子级选项"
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
                  v-for="option in collapsedAttributeIds.has(attribute.id)
                    ? []
                    : attribute.children"
                  :key="option.id"
                  class="label-editor-attribute-option"
                  data-attribute-target="attributes"
                  data-attribute-option
                >
                  <span class="label-editor-option-indent" />
                  <a-input
                    v-model:value="option.displayName"
                    placeholder="选项显示名称"
                  />
                  <a-input
                    v-model:value="option.exportName"
                    placeholder="选项导出名称"
                  />
                  <a-radio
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
                    title="删除子级选项"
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
            </div>
            <a-button
              dashed
              class="label-editor-attribute-add"
              @click="addAttribute('attributes')"
              ><PlusOutlined /> 新增属性</a-button
            >
          </section>

          <section
            v-if="selectedKind === 'label' && advancedConstraintFields.length"
            class="label-editor-panel"
          >
            <h2>高级选项</h2>
            <div class="label-editor-constraint-tabs label-editor-segmented">
              <button
                type="button"
                :class="{
                  'is-active': selectedItem.constraintMode === 'standard',
                }"
                @click="setConstraintMode('standard')"
              >
                标准约束
              </button>
              <button
                type="button"
                :class="{
                  'is-active': selectedItem.constraintMode === 'range',
                }"
                @click="setConstraintMode('range')"
              >
                范围约束
              </button>
            </div>
            <div
              class="label-editor-constraints label-editor-constraints--aligned"
            >
              <label
                v-for="field in advancedConstraintFields"
                :key="field.key"
                :class="
                  selectedItem.constraintMode === 'range'
                    ? 'label-editor-constraint-field--range'
                    : 'label-editor-constraint-field--standard'
                "
              >
                <span
                  >{{ field.label
                  }}{{ selectedItem.constraintMode === "range" ? "范围" : "" }}
                </span>
                <template v-if="selectedItem.constraintMode === 'range'">
                  <a-input v-if="field.key === 'points'" value="3" disabled />
                  <a-input
                    v-else
                    v-model:value="selectedItem.constraints[field.key][0]"
                    placeholder="最小值"
                  />
                  <em>~</em>
                  <a-input
                    v-model:value="selectedItem.constraints[field.key][1]"
                    placeholder="最大值"
                  />
                </template>
                <a-input
                  v-else
                  v-model:value="selectedItem.constraints[field.key][0]"
                  placeholder="请输入"
                />
                <i>{{ field.unit }}</i>
              </label>
            </div>
          </section>
        </template>
        <a-empty v-else description="请选择标签" />
      </main>
    </div>

    <footer class="label-editor-footer" data-editor-footer>
      <a-button @click="emit('close')"><span>取消</span></a-button>
      <a-button type="primary" @click="save"><span>保存</span></a-button>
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
  grid-template-columns: minmax(320px, 35%) minmax(0, 1fr);
  flex: 1 1 auto;
  min-height: 0;
}
.label-editor-sidebar {
  min-width: 0;
  overflow: auto;
  border-right: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
.label-editor-tree-section {
  padding: 24px 20px;
  border-bottom: 1px solid var(--dm-border-2);
}
.label-editor-tree-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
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
  font-size: 16px;
}
.label-editor-tree-heading span {
  color: var(--dm-text-3);
  font-size: 13px;
}
.label-editor-tree-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.label-editor-tree-row {
  display: grid;
  grid-template-columns: 20px minmax(0, auto) minmax(0, 1fr) auto;
  align-items: center;
  min-height: 38px;
  gap: 8px;
  width: 100%;
  padding: 4px 8px;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--dm-text);
  cursor: pointer;
  text-align: left;
}
.label-editor-tree-row.is-selected {
  background: #e8faf4;
  color: #0e9f78;
}
.label-editor-tree-row small {
  overflow: hidden;
  color: var(--dm-text-3);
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
  color: var(--dm-text);
}
.label-editor-sidebar .label-editor-row-actions .ant-btn:hover,
.label-editor-sidebar .label-editor-new-row .ant-btn:hover,
.label-editor-model-matching-row .ant-btn:hover {
  color: var(--dm-text);
  background: var(--dm-fill-2);
}
.label-editor-tree-attribute {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: 42px;
  padding: 8px;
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
  margin-left: 76px;
  padding: 7px 8px;
  color: var(--dm-text-3);
  font-size: 13px;
}
.label-editor-add-button {
  margin-top: 12px;
  border-style: dashed;
}
.label-editor-model-matching {
  padding: 20px;
  border-bottom: 1px solid var(--dm-border-2);
}
.label-editor-model-matching-heading {
  display: flex;
  align-items: center;
  gap: 10px;
}
.label-editor-model-matching-heading strong {
  font-size: 16px;
}
.label-editor-model-matching-heading > span {
  flex: 1;
  color: var(--dm-text-3);
  font-size: 13px;
}
.label-editor-model-matching-columns {
  display: grid;
  grid-template-columns: minmax(70px, 1fr) 24px minmax(150px, 1.5fr) 32px;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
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
  gap: 10px;
  margin-top: 16px;
}
.label-editor-model-matching-row {
  display: grid;
  grid-template-columns: minmax(70px, 1fr) 24px minmax(150px, 1.5fr) 32px;
  align-items: center;
  gap: 8px;
}
.label-editor-model-matching-label {
  overflow: hidden;
  color: var(--dm-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.label-editor-model-matching-arrow {
  color: var(--dm-text-3);
  text-align: center;
}
.label-editor-model-matching-select {
  width: 100%;
}
.label-editor-new-row {
  display: grid;
  grid-template-columns:
    34px minmax(110px, 1fr) minmax(110px, 1fr)
    110px auto 32px;
  gap: 8px;
  align-items: center;
  margin-top: 12px;
}
.label-editor-new-row.is-global {
  grid-template-columns: minmax(110px, 1fr) minmax(110px, 1fr) auto 32px;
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
  min-width: 0;
  overflow: auto;
  padding: 16px;
}
.label-editor-panel {
  --editor-basic-field-width: calc((100% - 72px) / 4);
  margin-bottom: 16px;
  padding: 24px;
  border-radius: 4px;
  background: var(--dm-bg-container);
}
.label-editor-panel h2 {
  margin: 0 0 20px;
  font-size: 18px;
}
.label-editor-panel h2 small {
  margin-left: 8px;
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
  grid-template-columns: repeat(4, var(--editor-basic-field-width));
}
.label-editor-basic-grid label {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 8px;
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
.label-editor-attribute-row {
  display: grid;
  grid-template-columns:
    28px calc((100% - 72px) / 4) calc((100% - 72px) / 4) 130px
    auto;
  align-items: center;
  gap: 10px;
}
.label-editor-attribute-option {
  display: grid;
  grid-template-columns:
    52px minmax(140px, 1fr) minmax(140px, 1fr) 130px
    32px;
  align-items: center;
  gap: 10px;
}
.label-editor-option-indent {
  height: 1px;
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
.label-editor-constraints {
  display: grid;
  grid-template-columns: repeat(3, var(--editor-basic-field-width));
  gap: 24px;
  margin-top: 20px;
}
.label-editor-constraints label {
  display: grid;
  grid-template-columns: 1fr auto 1fr auto;
  align-items: center;
  gap: 8px;
}
.label-editor-constraints label.label-editor-constraint-field--standard {
  grid-template-columns: minmax(0, 1fr) auto;
  justify-content: start;
}
.label-editor-constraints label > span {
  grid-column: 1 / -1;
}
.label-editor-constraints em,
.label-editor-constraints i {
  color: var(--dm-text-3);
  font-style: normal;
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
  min-width: 76px;
  height: 38px;
}
.label-editor-footer :deep(.ant-btn-primary) {
  min-width: 92px;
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
    grid-template-columns: minmax(230px, 35%) minmax(0, 1fr);
  }
  .label-editor-basic-grid,
  .label-editor-constraints {
    grid-template-columns: 1fr;
  }
  .label-editor-attribute-row,
  .label-editor-attribute-option {
    grid-template-columns: 1fr;
  }
  .label-editor-option-indent {
    display: none;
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
