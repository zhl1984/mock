<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import {
  BorderOutlined,
  CheckOutlined,
  ClockCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  DownOutlined,
  LeftOutlined,
  GlobalOutlined,
  RobotOutlined,
  TagOutlined,
  TagsOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";

import DmAppFormPageShell from "@/components/Form/FormPageShell.vue";
import LabelColorPicker from "./LabelColorPicker.vue";
import SkeletonConfigEditor from "./SkeletonConfigEditor.vue";
import AttributeEditor from "@/components/AttributeEditor/AttributeEditor.vue";
import LabelRuleBindings from "./LabelRuleBindings.vue";
import ModelAttributeMappings from "./ModelAttributeMappings.vue";
import {
  hasDuplicateAttributeMatches,
  reconcileModelMatches,
  type LabelAttributeMatch,
} from "../model-mappings";
import {
  copyLabelRuleBinding,
  loadBindingRules,
  validEnabledBindings,
} from "../rule-bindings";

import { checkModelLabelMatchingAuthorizationMock } from "@/api/label-template-editor";
import { getLabelTemplateMock } from "../mock-data";
import {
  cloneEditorData,
  createDefaultLabelAttribute,
  getLabelTemplateEditorData,
  MODEL_OUTPUT_LABEL_OPTIONS,
  saveLabelTemplateEditorData,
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
const isBevLaneLine = ref(false);
// 各区块独立控制展示，保留表单实例和未保存输入。
const basicExpanded = ref(true);
const derivationExpanded = ref(true);
const attributesExpanded = ref(true);
const skeletonExpanded = ref(true);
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
    const [template, editorData] = await Promise.all([
      getLabelTemplateMock(props.templateId),
      getLabelTemplateEditorData(props.templateId),
    ]);
    isBevLaneLine.value = template?.dataType === "bev-lane-line";
    // 兼容此前使用通用工具列表保存的 BEV 模板。
    if (isBevLaneLine.value) {
      editorData.derivedLabels ??= [];
      for (const label of editorData.labels) {
        if (
          !bevToolOptions.value.some((option) => option.value === label.tool)
        ) {
          label.tool = "rectangle";
        }
      }
    }
    draft.value = editorData;
    const selectedLabel =
      visibleLabels.value.find((item) => item.id === "truck") ??
      visibleLabels.value[0];
    selectedId.value =
      selectedLabel?.id ?? draft.value.globalLabels[0]?.id ?? "";
    lastSelectedIds.label = selectedLabel?.id ?? "";
    lastSelectedIds.global = draft.value.globalLabels[0]?.id ?? "";
    lastSelectedIds.derived = draft.value.derivedLabels?.[0]?.id ?? "";
    lastSelectedIds.object =
      draft.value.labels.find((item) => item.scope === "object")?.id ?? "";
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
type EditorTab = "label" | "object" | "global" | "derived" | "model" | "rules";
const activeLabelTab = ref<EditorTab>("label");
const showLabelSidebar = computed(
  () => !["model", "rules"].includes(activeLabelTab.value),
);
const isDerived = computed(() => activeLabelTab.value === "derived");
const selectedKind = ref<"label" | "global">("label");
const selectedId = ref(
  draft.value.labels.find((item) => item.id === "truck")?.id ??
    draft.value.labels[0]?.id ??
    draft.value.globalLabels[0]?.id ??
    "",
);
const lastSelectedIds = reactive<
  Record<"label" | "object" | "global" | "derived", string>
>({
  object: "",
  derived: "",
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
const bevToolOptions = computed(() => [
  { value: "rectangle", label: t("labelManagement.editor.bevTools.rectangle") },
  { value: "line", label: t("laneLineProject.polyline") },
  { value: "polygon", label: t("labelManagement.editor.bevTools.polygon") },
  {
    value: "straight-line",
    label: t("labelManagement.editor.bevTools.straightLine"),
  },
]);
const isEmbodied = computed(() => draft.value.editorKind === "embodied");
const isSegment = computed(
  () => isEmbodied.value && activeLabelTab.value === "label",
);
const visibleLabels = computed(() => {
  if (isDerived.value) return draft.value.derivedLabels ?? [];
  if (!isEmbodied.value) return draft.value.labels;
  const scope = activeLabelTab.value === "object" ? "object" : "segment";
  return draft.value.labels.filter((item) => item.scope === scope);
});
const sidebarItems = computed(() =>
  selectedKind.value === "global"
    ? draft.value.globalLabels
    : visibleLabels.value,
);
const editorTabs = computed(() =>
  isEmbodied.value
    ? [
        {
          value: "label" as const,
          label: t("labelManagement.editor.embodied.segment.tab"),
          icon: ClockCircleOutlined,
        },
        {
          value: "object" as const,
          label: t("labelManagement.editor.embodied.object.tab"),
          icon: BorderOutlined,
        },
        {
          value: "global" as const,
          label: t("labelManagement.editor.embodied.global.tab"),
          icon: GlobalOutlined,
        },
      ]
    : [
        {
          value: "label" as const,
          label: t("labelManagement.editor.tabs.custom"),
          icon: TagOutlined,
        },
        ...(isBevLaneLine.value
          ? [
              {
                value: "derived" as const,
                label: t("labelManagement.editor.derivedTab"),
                icon: TagsOutlined,
              },
            ]
          : []),
        {
          value: "global" as const,
          label: t("labelManagement.editor.tabs.global"),
          icon: GlobalOutlined,
        },
        {
          value: "model" as const,
          label: t("labelManagement.editor.tabs.model"),
          icon: RobotOutlined,
        },
        {
          value: "rules" as const,
          label: t("genericRules.bindings.tab"),
          icon: SafetyCertificateOutlined,
        },
      ].filter(
        (tab) =>
          !isBevLaneLine.value ||
          (tab.value !== "model" && tab.value !== "rules"),
      ),
);
// 作用域决定业务文案和表单，不通过可编辑的标签名称判断用途。
const editorCopy = computed(() => {
  if (isEmbodied.value) {
    const scope =
      activeLabelTab.value === "global"
        ? "global"
        : activeLabelTab.value === "object"
          ? "object"
          : "segment";
    const prefix = `labelManagement.editor.embodied.${scope}`;
    return {
      group: t(`${prefix}.group`),
      add: t(`${prefix}.add`),
      basic: t(`${prefix}.basic`),
      name: t(`${prefix}.name`),
      attributes: t(`${prefix}.attributes`),
      color: t(`${prefix}.color`),
      empty: t(`${prefix}.empty`),
    };
  }
  return {
    group: t("labelManagement.editor.labelGroup"),
    add: t("labelManagement.createLabel.actions.submit"),
    basic: "基本信息",
    name: "标签名称",
    attributes: "属性信息",
    color: t("labelManagement.editor.colors.label"),
    empty: "请选择标签",
  };
});
const canConfigureTool = computed(
  () => selectedKind.value === "label" && !isSegment.value,
);
const showColorField = computed(
  () =>
    selectedKind.value === "label" &&
    (!isEmbodied.value || activeLabelTab.value === "object"),
);
const availableToolOptions = computed(() => {
  if (isDerived.value)
    return [
      {
        value: "derived-center",
        label: t("labelManagement.editor.derivation.center"),
      },
      {
        value: "derived-connection",
        label: t("labelManagement.editor.derivation.connection"),
      },
    ];
  if (isBevLaneLine.value) return bevToolOptions.value;
  if (isEmbodied.value) {
    return toolOptions.filter((item) => item.value === "rectangle");
  }
  return toolOptions;
});
const showSkeletonConfig = computed(
  () =>
    !isEmbodied.value &&
    selectedKind.value === "label" &&
    selectedItem.value?.tool === "skeleton",
);

const selectedItem = computed<LabelEditorItem | undefined>(() => {
  const source =
    selectedKind.value === "label"
      ? isDerived.value
        ? (draft.value.derivedLabels ?? [])
        : draft.value.labels
      : draft.value.globalLabels;
  return source.find((item) => item.id === selectedId.value);
});

const derivationSources = computed(() => [
  ...draft.value.labels.filter((label) =>
    ["line", "straight-line"].includes(label.tool ?? ""),
  ),
  ...(draft.value.derivedLabels ?? []),
]);

/** 基标签候选排除正在配置的派生标签。 */
function getEligibleSources(labelId?: string): LabelEditorItem[] {
  return derivationSources.value.filter((label) => label.id !== labelId);
}

const derivationSourceOptions = computed(() =>
  getEligibleSources(selectedItem.value?.id).map((label) => ({
    value: label.id,
    label: label.displayName,
  })),
);

/** 删除或更换源工具后，按稳定ID清理派生关系。 */
watch(derivationSources, () => {
  for (const label of draft.value.derivedLabels ?? []) {
    if (label.derivation) {
      const sources = getEligibleSources(label.id);
      label.derivation.sourceLabelIds = label.derivation.sourceLabelIds.filter(
        (id) => sources.some((source) => source.id === id),
      );
    }
  }
});

/** 仅保存有效的基标签 ID。 */
function setDerivationSources(value: unknown): void {
  const config = selectedItem.value?.derivation;
  if (!config || !Array.isArray(value)) return;
  config.sourceLabelIds = getEligibleSources(selectedItem.value?.id)
    .filter((label) => value.includes(label.id))
    .map((label) => label.id);
}

/** 校验至少选择一个有效基标签。 */
function hasValidDerivationSources(label: LabelEditorItem): boolean {
  const ids = label.derivation?.sourceLabelIds ?? [];
  const sources = getEligibleSources(label.id);
  return (
    ids.length > 0 &&
    ids.every((id) => sources.some((source) => source.id === id))
  );
}

/** 派生标签和普通标签共用编辑操作，各自的集合独立保存。 */
function labelCollection(kind: "label" | "global"): LabelEditorItem[] {
  if (kind === "global") return draft.value.globalLabels;
  return isDerived.value
    ? (draft.value.derivedLabels ??= [])
    : draft.value.labels;
}

const showLineOptions = computed(
  () =>
    isBevLaneLine.value &&
    selectedKind.value === "label" &&
    selectedItem.value?.tool === "line",
);
const showRectangleKeypoints = computed(
  () =>
    isBevLaneLine.value &&
    selectedKind.value === "label" &&
    selectedItem.value?.tool === "rectangle",
);
const lineOptions = [
  { kind: "color", name: "Line Color" },
  { kind: "style", name: "Line Style" },
] as const;
type LineOption = (typeof lineOptions)[number];
const lineOptionStates = computed(() =>
  lineOptions.map((option) => ({
    ...option,
    enabled:
      selectedItem.value?.attributes.some(
        (attribute) =>
          attribute.lineOptionKind === option.kind &&
          attribute.lineOptionEnabled === true,
      ) ?? false,
  })),
);

/** 保留关闭的系统枚举草稿，重新开启时恢复其选项。 */
function setLineOption(option: LineOption, enabled: boolean): void {
  const label = selectedItem.value;
  if (!label || !showLineOptions.value) return;
  const existing = label.attributes.find(
    (attribute) => attribute.lineOptionKind === option.kind,
  );
  if (existing) {
    existing.lineOptionEnabled = enabled;
    if (enabled) {
      attributesExpanded.value = true;
      expandedAttributeId.value = existing.id;
    } else if (expandedAttributeId.value === existing.id) {
      expandedAttributeId.value = null;
    }
    return;
  }
  if (!enabled) return;
  const id = `line-option-${option.kind}`;
  label.attributes.push({
    ...createDefaultLabelAttribute(id),
    displayName: option.name,
    exportName: option.name,
    type: "enum",
    lineOptionKind: option.kind,
    lineOptionEnabled: true,
    children: [
      {
        id: `${id}-initial`,
        displayName: "",
        exportName: "",
        value: "",
        description: "",
        isDefault: false,
      },
    ],
  });
  attributesExpanded.value = true;
  expandedAttributeId.value = id;
}

/** 为全部自定义标签生成独立映射行，其他标签占用的模型输出保持置灰。 */
const modelLabelRows = computed(() =>
  draft.value.labels.map((item) => {
    const match = draft.value.modelLabelMatches.find(
      (entry) => entry.labelId === item.id,
    );
    return {
      id: item.id,
      label: item,
      match,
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

// 选中状态仅用于三栏浏览，不写入模板；列表删除后自然回退首项。
const selectedModelLabelId = ref("");
const selectedModelLabel = computed(
  () =>
    modelLabelRows.value.find(
      (item) => item.id === selectedModelLabelId.value,
    ) ?? modelLabelRows.value[0],
);

/** 左栏行和下拉框共用选中关系，中右栏始终跟随当前标签。 */
function selectModelLabel(id: string): void {
  selectedModelLabelId.value = id;
}

/** 属性及枚举编辑后只清理失效关系；名称和枚举值变动保持稳定ID对应。 */
watch(
  () =>
    draft.value.labels.map((label) => ({
      id: label.id,
      attributes: label.attributes.map((attribute) => ({
        id: attribute.id,
        type: attribute.type,
        options: attribute.children.map((option) => option.id),
      })),
    })),
  () => {
    draft.value.modelLabelMatches = reconcileModelMatches(
      draft.value.labels,
      draft.value.modelLabelMatches,
    );
  },
  { deep: true, flush: "sync" },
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
function handleModelMatchingToggle(enabled: boolean | string | number): void {
  if (Boolean(enabled)) {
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

/** 选择当前分组标签，片段、对象及整段分别保留最近选择。 */
function selectItem(kind: "label" | "global", id: string): void {
  selectedKind.value = kind;
  selectedId.value = id;
  lastSelectedIds[
    isDerived.value
      ? "derived"
      : isEmbodied.value && activeLabelTab.value === "object"
        ? "object"
        : kind
  ] = id;
  const source = labelCollection(kind);
  expandedAttributeId.value =
    source.find((item) => item.id === id)?.attributes[0]?.id ?? null;
}

/** 按业务作用域切换且保留各组选项；2D模型页签不自动启用匹配。 */
function switchLabelGroup(tab: EditorTab): void {
  activeLabelTab.value = tab;
  if (!showLabelSidebar.value) {
    newLabelKind.value = null;
    return;
  }
  const kind = tab === "global" ? "global" : "label";
  const source =
    kind === "label" ? visibleLabels.value : draft.value.globalLabels;
  const previous =
    lastSelectedIds[
      tab === "derived" ? "derived" : tab === "object" ? "object" : kind
    ];
  const target = source.find((item) => item.id === previous) ?? source[0];
  if (target) selectItem(kind, target.id);
  else {
    selectedKind.value = kind;
    selectedId.value = "";
    expandedAttributeId.value = null;
  }
  newLabelKind.value = null;
}

/** 在当前作用域创建草稿，新增动作不配置画面绘图工具。 */
function openNewLabel(kind: "label" | "global"): void {
  newLabelKind.value = kind;
  newLabel.displayName = "";
  newLabel.color = "#662af5";
  newLabel.tool = isDerived.value ? "derived-center" : "rectangle";
}

function closeNewLabel(): void {
  newLabelKind.value = null;
}

/** 新标签从空属性列表开始，由底部新增属性入口显式创建第一行。 */
function confirmNewLabel(kind: "label" | "global"): void {
  const displayName = newLabel.displayName.trim();
  if (!displayName) return;
  const source = labelCollection(kind);
  const id = `${kind}-${Date.now()}-${source.length + 1}`;
  source.push({
    id,
    displayName,
    exportName: displayName,
    color: newLabel.color,
    ...(isEmbodied.value && kind === "label"
      ? {
          scope:
            activeLabelTab.value === "object"
              ? ("object" as const)
              : ("segment" as const),
        }
      : {}),
    tool: kind === "label" && !isSegment.value ? newLabel.tool : undefined,
    ...(isDerived.value
      ? { derivation: { sourceLabelIds: [], singleSideDistance: 30 } }
      : {}),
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
  if (
    kind === "label" &&
    !isDerived.value &&
    draft.value.modelMatchingEnabled
  ) {
    draft.value.modelLabelMatches.push({ labelId: id, modelLabel: undefined });
  }
  selectItem(kind, id);
  closeNewLabel();
}

function copyItem(kind: "label" | "global", item: LabelEditorItem): void {
  const source = labelCollection(kind);
  const baseId = `${item.id}-copy`;
  let id = baseId;
  let suffix = 2;
  while (source.some((candidate) => candidate.id === id)) {
    id = `${baseId}-${suffix}`;
    suffix += 1;
  }
  source.push({
    ...cloneEditorData({
      name: "",
      labels: [item],
      globalLabels: [],
      modelMatchingEnabled: false,
      modelLabelMatches: [],
    }).labels[0],
    id,
  });
  if (
    kind === "label" &&
    !isDerived.value &&
    draft.value.modelMatchingEnabled
  ) {
    draft.value.modelLabelMatches.push({ labelId: id, modelLabel: undefined });
  }
  if (kind === "label" && !isDerived.value && draft.value.labelRuleBindings) {
    draft.value.labelRuleBindings = copyLabelRuleBinding(
      draft.value.labelRuleBindings,
      item.id,
      id,
    );
  }
  message.success("复制成功");
}

/** 执行标签删除并选中同组内的相邻项。 */
function removeItem(kind: "label" | "global", id: string): void {
  const source = labelCollection(kind);
  const index = source.findIndex((item) => item.id === id);
  if (index < 0) return;
  source.splice(index, 1);
  if (kind === "label" && !isDerived.value) {
    deleteModelLabelMatch(id);
    if (draft.value.labelRuleBindings)
      draft.value.labelRuleBindings = draft.value.labelRuleBindings.filter(
        (binding) => binding.labelId !== id,
      );
  }
  if (selectedKind.value === kind && selectedId.value === id) {
    // 具身分组清空后保留本组空态，不能选中别组的动作或对象。
    if (isEmbodied.value || isDerived.value) {
      const fallback = sidebarItems.value[0];
      if (fallback) selectItem(kind, fallback.id);
      else {
        selectedId.value = "";
        expandedAttributeId.value = null;
      }
      return;
    }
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
    !isDerived.value &&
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

/** 按标签 ID 更新对应映射，新增标签在首次配置时补齐映射记录。 */
function handleModelLabelChange(labelId: string, value: unknown): void {
  ensureModelLabelMatches();
  const match = draft.value.modelLabelMatches.find(
    (entry) => entry.labelId === labelId,
  );
  if (match) {
    const modelLabel = typeof value === "string" ? value : undefined;
    // 即使两个模型标签存在同名属性，也不擅自继承原模型的下级映射。
    if (match.modelLabel !== modelLabel) {
      match.modelLabel = modelLabel;
      delete match.attributeMatches;
    }
  }
}

/** 子表单输出独立数组，和标签映射一起参与显式保存及JSON导出。 */
function handleAttributeMatchesChange(
  labelId: string,
  matches: LabelAttributeMatch[],
): void {
  const match = draft.value.modelLabelMatches.find(
    (entry) => entry.labelId === labelId,
  );
  if (match?.modelLabel) match.attributeMatches = matches;
}

/** 判断普通标签是否已配置模型标签，用于左侧轻量状态提示。 */
function hasModelLabelMatch(labelId: string): boolean {
  return draft.value.modelLabelMatches.some(
    (match) => match.labelId === labelId && Boolean(match.modelLabel),
  );
}
/** 标签改名仍同步导出字段，与属性编辑的提取无关。 */
function syncItemExportName(item: LabelEditorItem): void {
  item.exportName = item.displayName.trim();
}

/** 共享组件请求删除，父层只替换当前标签的属性集合。 */
function handleRemoveAttribute(id: string): void {
  if (selectedItem.value)
    selectedItem.value.attributes = selectedItem.value.attributes.filter(
      (item) => item.id !== id,
    );
}

/** 下载当前完整草稿，导出不会提交或改变当前标签类别。 */
function handleExportJson(): void {
  const blob = new Blob([JSON.stringify(draft.value, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const name = draft.value.name.trim().replace(/[<>:"/\\|?*]/g, "_");
  link.href = url;
  link.download = `${name || `label-template-${props.templateId}`}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  // 等待浏览器接收下载后释放临时 URL，避免截断文件读取。
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 历史草稿也需校验模型标签唯一性，防止保存重复映射。 */
function hasDuplicateModelLabelMatches(): boolean {
  const selectedModelLabels = draft.value.modelLabelMatches
    .map((match) => match.modelLabel)
    .filter((modelLabel): modelLabel is string => Boolean(modelLabel));
  return new Set(selectedModelLabels).size !== selectedModelLabels.length;
}

/** 验证后保存完整编辑数据；失败保留草稿，不发出关闭或成功通知。 */
async function save(): Promise<void> {
  if (loading.value || loadFailed.value || saving.value) return;
  if (isBevLaneLine.value) {
    const invalid = draft.value.derivedLabels?.find((label) => {
      const config = label.derivation;
      return (
        !config ||
        !hasValidDerivationSources(label) ||
        (label.tool === "derived-center" &&
          (!Number.isFinite(config.singleSideDistance) ||
            config.singleSideDistance < 0))
      );
    });
    if (invalid) {
      switchLabelGroup("derived");
      selectItem("label", invalid.id);
      derivationExpanded.value = true;
      message.error(
        t(
          hasValidDerivationSources(invalid)
            ? "labelManagement.editor.derivation.invalidDistance"
            : "labelManagement.editor.derivation.invalidSources",
        ),
      );
      return;
    }
  }
  if (!isBevLaneLine.value && hasDuplicateModelLabelMatches()) {
    message.error(t("labelManagement.editor.modelMatching.duplicate"));
    return;
  }
  if (
    !isBevLaneLine.value &&
    hasDuplicateAttributeMatches(draft.value.modelLabelMatches)
  ) {
    message.error(t("labelManagement.editor.modelMatching.duplicateAttribute"));
    activeLabelTab.value = "model";
    return;
  }
  saving.value = true;
  try {
    // 规则可能在编辑期间被删除，保存前复查当前列表；不清除用户原ID。
    const bindings = draft.value.labelRuleBindings ?? [];
    if (
      !isBevLaneLine.value &&
      bindings.some((binding) => binding.enabled) &&
      !validEnabledBindings(bindings, await loadBindingRules())
    ) {
      message.error(t("genericRules.bindings.invalid"));
      activeLabelTab.value = "rules";
      return;
    }
    await saveLabelTemplateEditorData(props.templateId, draft.value);
  } catch {
    saving.value = false;
    message.error(t("common.mockSaveFailed"));
    return;
  } finally {
    saving.value = false;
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
      <div class="label-editor-name-field">
        <label for="label-editor-template-name">{{
          t("labelManagement.editor.templateName")
        }}</label>
        <a-input
          id="label-editor-template-name"
          v-model:value="draft.name"
          data-template-name
          class="label-editor-template-name"
          :aria-label="t('labelManagement.editor.templateName')"
        />
      </div>
      <nav
        class="label-editor-group-tabs label-editor-segmented"
        role="tablist"
        :aria-label="t('labelManagement.editor.labelCategory')"
      >
        <button
          v-for="tab in editorTabs"
          :key="tab.value"
          type="button"
          role="tab"
          :data-label-group-tab="tab.value"
          :aria-selected="activeLabelTab === tab.value"
          :class="{ 'is-active': activeLabelTab === tab.value }"
          @click="switchLabelGroup(tab.value)"
        >
          <component :is="tab.icon" aria-hidden="true" />
          <span class="label-editor-group-text">{{ tab.label }}</span>
        </button>
      </nav>
      <div class="label-editor-header-actions">
        <a-tooltip :title="t('labelManagement.editor.exportJson')">
          <a-button
            type="text"
            :aria-label="t('labelManagement.editor.exportJson')"
            @click="handleExportJson"
          >
            <template #icon><DownloadOutlined /></template>
          </a-button>
        </a-tooltip>
      </div>
    </header>

    <div
      class="label-editor-workspace"
      :class="{
        'label-editor-workspace--model': !showLabelSidebar,
      }"
    >
      <aside v-if="showLabelSidebar" class="label-editor-sidebar">
        <section
          data-editor-section="label-groups"
          class="label-editor-tree-section label-editor-sidebar-section"
        >
          <div class="label-editor-section-heading label-editor-tree-heading">
            <h2 class="label-editor-tree-title font-md">
              {{ editorCopy.group }}
              <span>{{ sidebarItems.length }}</span>
            </h2>
            <a-button
              v-if="!newLabelKind"
              type="link"
              class="label-editor-add-button"
              @click="openNewLabel(selectedKind)"
            >
              {{ editorCopy.add }}
            </a-button>
          </div>

          <template v-if="selectedKind === 'label'">
            <div class="label-editor-tree-list">
              <button
                v-for="item in visibleLabels"
                :key="item.id"
                type="button"
                class="label-editor-tree-row"
                :class="{
                  'is-selected': selectedId === item.id,
                  'label-editor-tree-row--segment': isSegment,
                }"
                :data-label-row="item.id"
                @click="selectItem('label', item.id)"
              >
                <span
                  v-if="!isSegment"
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
                :placeholder="editorCopy.name"
              />
              <a-tooltip :title="editorCopy.add">
                <a-button
                  type="text"
                  class="label-editor-confirm-add"
                  :aria-label="editorCopy.add"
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
                :placeholder="editorCopy.name"
              />
              <a-tooltip :title="editorCopy.add">
                <a-button
                  type="text"
                  class="label-editor-confirm-add"
                  :aria-label="editorCopy.add"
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
        <LabelRuleBindings
          v-if="activeLabelTab === 'rules'"
          v-model="draft.labelRuleBindings"
          :labels="draft.labels"
          class="pd-20"
        />
        <section
          v-else-if="activeLabelTab === 'model'"
          class="label-editor-panel label-editor-model-matching"
        >
          <div class="label-editor-model-matching-heading">
            <div>
              <strong>{{
                $t("labelManagement.editor.modelMatching.title")
              }}</strong>
            </div>
            <a-switch
              data-model-matching-switch
              :checked="draft.modelMatchingEnabled"
              :loading="modelMatchingChecking"
              @change="handleModelMatchingToggle"
            />
          </div>
          <div
            v-if="draft.modelMatchingEnabled && selectedModelLabel"
            class="label-editor-mapping-columns"
          >
            <section class="label-editor-mapping-labels">
              <h3 class="font-md">
                {{ $t("labelManagement.editor.modelMatching.labelsTitle") }}
              </h3>
              <div class="label-editor-mapping-column-head font-xs">
                <span>{{
                  $t("labelManagement.editor.modelMatching.templateLabel")
                }}</span>
                <span>{{
                  $t("labelManagement.editor.modelMatching.modelLabel")
                }}</span>
              </div>
              <div
                v-for="item in modelLabelRows"
                :key="item.id"
                :data-model-label-row="item.id"
                class="label-editor-model-matching-detail"
                :class="{
                  'label-editor-model-matching-detail--selected':
                    selectedModelLabel.id === item.id,
                }"
                data-model-matching-detail
                @click="selectModelLabel(item.id)"
                @focusin="selectModelLabel(item.id)"
              >
                <button
                  type="button"
                  class="label-editor-mapping-name font-base"
                  :aria-pressed="selectedModelLabel.id === item.id"
                  @click="selectModelLabel(item.id)"
                >
                  {{ item.displayName }}
                </button>
                <label>
                  <a-select
                    :id="`model-label-${item.id}`"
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
            </section>
            <ModelAttributeMappings
              :key="selectedModelLabel.id"
              :label="selectedModelLabel.label"
              :match="selectedModelLabel.match"
              @change="
                handleAttributeMatchesChange(selectedModelLabel.id, $event)
              "
            />
          </div>
          <a-empty
            v-else-if="draft.modelMatchingEnabled"
            description="请选择标签"
            class="label-editor-model-matching-hint"
          />
        </section>
        <template v-else-if="selectedItem">
          <section
            class="label-editor-panel"
            :class="{ 'label-editor-panel--collapsed': !basicExpanded }"
          >
            <div
              class="label-editor-section-heading label-editor-panel-heading"
            >
              <h2 class="font-md">{{ editorCopy.basic }}</h2>
              <a-button
                type="text"
                size="small"
                :aria-expanded="basicExpanded"
                :aria-label="
                  t(
                    basicExpanded
                      ? 'labelManagement.editor.collapseSection'
                      : 'labelManagement.editor.expandSection',
                    { name: editorCopy.basic },
                  )
                "
                aria-controls="label-editor-basic-content"
                @click="basicExpanded = !basicExpanded"
              >
                <template #icon
                  ><DownOutlined v-if="basicExpanded" /><LeftOutlined v-else
                /></template>
              </a-button>
            </div>
            <div
              v-show="basicExpanded"
              id="label-editor-basic-content"
              class="label-editor-basic-grid label-editor-basic-grid--aligned"
              :class="{
                'label-editor-basic-grid--tool-options':
                  showLineOptions || showRectangleKeypoints,
              }"
            >
              <label>
                <span><b>*</b> {{ editorCopy.name }}</span>
                <a-input
                  v-model:value="selectedItem.displayName"
                  class="label-editor-basic-name-input"
                  @input="syncItemExportName(selectedItem)"
                />
              </label>
              <label v-if="canConfigureTool">
                <span
                  ><b>*</b>
                  {{
                    isEmbodied
                      ? $t("labelManagement.editor.embodied.object.drawing")
                      : "标注工具"
                  }}</span
                >
                <a-select
                  v-model:value="selectedItem.tool"
                  :options="availableToolOptions"
                />
              </label>
              <div v-if="showColorField" class="label-editor-color-field">
                <span>{{ editorCopy.color }}</span>
                <LabelColorPicker
                  :key="selectedItem.id"
                  v-model:value="selectedItem.color"
                />
              </div>
              <div v-if="showLineOptions" class="label-editor-line-options">
                <label v-for="option in lineOptionStates" :key="option.kind">
                  <span>{{
                    t(`labelManagement.editor.dynamicLine.${option.kind}`)
                  }}</span>
                  <a-switch
                    :checked="option.enabled"
                    :aria-label="
                      t(`labelManagement.editor.dynamicLine.${option.kind}`)
                    "
                    @update:checked="setLineOption(option, $event === true)"
                  />
                </label>
              </div>
              <label
                v-else-if="showRectangleKeypoints"
                class="label-editor-keypoints-field"
              >
                <span>{{
                  t("labelManagement.editor.rectangleKeypoints")
                }}</span>
                <a-switch
                  :checked="selectedItem.keypointsEnabled ?? false"
                  :aria-label="t('labelManagement.editor.rectangleKeypoints')"
                  @update:checked="
                    selectedItem.keypointsEnabled = $event === true
                  "
                />
              </label>
            </div>
          </section>

          <section
            v-if="isDerived && selectedItem.derivation"
            class="label-editor-panel"
            :class="{ 'label-editor-panel--collapsed': !derivationExpanded }"
          >
            <div
              class="label-editor-section-heading label-editor-panel-heading"
            >
              <h2 class="font-md">
                {{ t("labelManagement.editor.derivation.title") }}
              </h2>
              <a-button
                type="text"
                size="small"
                :aria-expanded="derivationExpanded"
                :aria-label="
                  t(
                    derivationExpanded
                      ? 'labelManagement.editor.collapseSection'
                      : 'labelManagement.editor.expandSection',
                    { name: t('labelManagement.editor.derivation.title') },
                  )
                "
                aria-controls="label-editor-derivation-content"
                @click="derivationExpanded = !derivationExpanded"
              >
                <template #icon>
                  <DownOutlined v-if="derivationExpanded" />
                  <LeftOutlined v-else />
                </template>
              </a-button>
            </div>
            <div
              v-show="derivationExpanded"
              id="label-editor-derivation-content"
              class="label-editor-basic-grid label-editor-basic-grid--aligned"
            >
              <label>
                <span
                  ><b>*</b>
                  {{ t("labelManagement.editor.derivation.sources") }}</span
                >
                <a-select
                  mode="multiple"
                  :value="selectedItem.derivation.sourceLabelIds"
                  :options="derivationSourceOptions"
                  :placeholder="
                    t('labelManagement.editor.derivation.sourcePlaceholder')
                  "
                  :aria-label="t('labelManagement.editor.derivation.sources')"
                  @update:value="setDerivationSources"
                />
              </label>
              <label v-if="selectedItem.tool === 'derived-center'">
                <span>{{
                  t("labelManagement.editor.derivation.distance")
                }}</span>
                <span class="label-editor-distance">
                  <a-input-number
                    v-model:value="selectedItem.derivation.singleSideDistance"
                    :min="0"
                    :controls="false"
                    :aria-label="
                      t('labelManagement.editor.derivation.distance')
                    "
                    aria-describedby="label-editor-distance-unit"
                  />
                  <span
                    id="label-editor-distance-unit"
                    class="label-editor-distance-unit"
                    >cm</span
                  >
                </span>
              </label>
            </div>
          </section>
          <section
            class="label-editor-panel"
            :class="{ 'label-editor-panel--collapsed': !attributesExpanded }"
          >
            <div
              class="label-editor-section-heading label-editor-panel-heading"
            >
              <h2 class="font-md">
                {{ editorCopy.attributes }}
              </h2>
              <a-button
                type="text"
                size="small"
                :aria-expanded="attributesExpanded"
                :aria-label="
                  t(
                    attributesExpanded
                      ? 'labelManagement.editor.collapseSection'
                      : 'labelManagement.editor.expandSection',
                    { name: editorCopy.attributes },
                  )
                "
                aria-controls="label-editor-attributes-content"
                @click="attributesExpanded = !attributesExpanded"
              >
                <template #icon
                  ><DownOutlined v-if="attributesExpanded" /><LeftOutlined
                    v-else
                /></template>
              </a-button>
            </div>
            <div
              v-show="attributesExpanded"
              id="label-editor-attributes-content"
            >
              <AttributeEditor
                :key="selectedItem.id"
                v-model="selectedItem.attributes"
                v-model:expanded-id="expandedAttributeId"
                collapsed-arrow="left"
                :show-sub-line="isBevLaneLine && selectedItem.tool === 'line'"
                :show-line-options="showLineOptions"
                @remove="handleRemoveAttribute"
              />
            </div>
          </section>

          <section
            v-if="showSkeletonConfig"
            class="label-editor-panel"
            :class="{ 'label-editor-panel--collapsed': !skeletonExpanded }"
          >
            <div
              class="label-editor-section-heading label-editor-panel-heading"
            >
              <h2 class="font-md">{{ t("labelSkeleton.title") }}</h2>
              <a-button
                type="text"
                size="small"
                :aria-expanded="skeletonExpanded"
                :aria-label="
                  t(
                    skeletonExpanded
                      ? 'labelManagement.editor.collapseSection'
                      : 'labelManagement.editor.expandSection',
                    { name: t('labelSkeleton.title') },
                  )
                "
                aria-controls="label-editor-skeleton-content"
                @click="skeletonExpanded = !skeletonExpanded"
              >
                <template #icon
                  ><DownOutlined v-if="skeletonExpanded" /><LeftOutlined v-else
                /></template>
              </a-button>
            </div>
            <div v-show="skeletonExpanded" id="label-editor-skeleton-content">
              <SkeletonConfigEditor
                :key="selectedItem.id"
                v-model="selectedItem.skeleton"
                :label-color="selectedItem.color"
              />
            </div>
          </section>
        </template>
        <div v-else class="label-editor-empty">
          <a-empty :description="editorCopy.empty" />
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
  /* 类别切换并入工具栏，标签列表与属性区占用完整工作区宽度。 */
  display: grid;
  grid-template-columns: minmax(0, 1fr);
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
  grid-template-columns: minmax(0, 1fr) auto minmax(32px, 1fr);
  align-items: center;
  gap: 16px;
  padding: 0 20px;
  border-bottom: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
.label-editor-name-field {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
}
.label-editor-name-field label {
  flex-shrink: 0;
  color: var(--dm-text);
  font-weight: 600;
  white-space: nowrap;
}
.label-editor-template-name {
  width: var(--editor-field-width);
  min-width: 0;
}
.label-editor-header-actions {
  justify-self: end;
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
.label-editor-segmented button + button {
  margin-left: -1px;
}
.label-editor-segmented button:last-child {
  border-radius: 0 4px 4px 0;
}
.label-editor-segmented button.is-active {
  z-index: 1;
  border-color: var(--dm-primary);
  color: var(--dm-primary);
}
.label-editor-workspace {
  grid-column: 1;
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
/* 复用原模式切换的连接式分段按钮，仅改变类别入口位置。 */
.label-editor-group-tabs {
  display: inline-grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
}
.label-editor-group-tabs button {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font: inherit;
  white-space: nowrap;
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
.label-editor-tree-row--segment {
  grid-template-columns: minmax(0, 1fr) auto auto;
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
  overflow-x: auto;
}
.label-editor-model-matching-heading {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 16px;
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
.label-editor-model-matching-heading :deep(.ant-switch) {
  flex: 0 0 auto;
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
.label-editor-panel-heading {
  justify-content: space-between;
}
.label-editor-panel--collapsed .label-editor-panel-heading {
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
.label-editor-basic-grid--tool-options {
  display: flex;
  flex-wrap: wrap;
}
.label-editor-basic-grid--tool-options
  > label:not(.label-editor-keypoints-field) {
  flex: 1 1 180px;
  max-width: var(--editor-field-width);
}
.label-editor-basic-grid--tool-options > .label-editor-color-field {
  flex: 0 1 var(--editor-field-width);
}
.label-editor-line-options {
  display: flex;
  flex-wrap: wrap;
  gap: 18px 24px;
}
.label-editor-line-options > label {
  white-space: nowrap;
}
.label-editor-line-options > label :deep(.ant-switch),
.label-editor-keypoints-field :deep(.ant-switch) {
  align-self: flex-start;
  margin-block: 5px;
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
.label-editor-distance {
  position: relative;
}
.label-editor-distance :deep(.ant-input-number) {
  width: 100%;
}
.label-editor-distance :deep(.ant-input-number-input) {
  padding-inline-end: 36px;
}
.label-editor-distance-unit {
  position: absolute;
  inset-inline-end: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--dm-text-3);
  font-weight: 400;
  pointer-events: none;
}
.label-editor-model-matching-detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  padding: 12px;
  border-radius: 4px;
  cursor: pointer;
}
.label-editor-model-matching-detail--selected {
  background: var(--dm-primary-bg);
  box-shadow: inset 0 0 0 1px var(--dm-primary);
}
.label-editor-mapping-columns {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  min-width: 1050px;
  margin-top: 20px;
}
.label-editor-mapping-labels {
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--dm-border-2);
  border-radius: 4px;
  background: var(--dm-bg-container);
}
.label-editor-mapping-labels h3 {
  margin: 0 0 20px;
  font-weight: 600;
}
.label-editor-mapping-column-head {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 0 12px;
  margin-bottom: 8px;
  color: var(--dm-text-3);
}
.label-editor-mapping-name {
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dm-text);
  font-weight: 600;
  line-height: 22px;
  overflow-wrap: anywhere;
  text-align: left;
  cursor: pointer;
}
.label-editor-model-matching-detail label {
  min-width: 0;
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
    grid-template-rows: auto minmax(0, 1fr);
  }
  .label-editor-header {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 12px;
    padding: 10px 16px;
  }
  .label-editor-group-tabs {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-self: center;
  }
  .label-editor-header-actions {
    grid-column: 2;
    grid-row: 1;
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
    grid-template-columns: minmax(0, var(--editor-field-width));
  }
}
</style>
