import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { message } from "ant-design-vue";
import {
  getLabelTemplateDetailApi,
  getLabelTemplateToolsApi,
  getLabelTemplateModelLabelsApi,
  saveLabelTemplateApi,
} from "@/api/label-template";
import type {
  LabelTemplateDetail,
  TemplateTool,
  TemplateModelLabel,
  TemplateLabel,
  SaveLabelTemplateInput,
} from "@/types/label-template";
import utils from "@/utils";
import { i18n } from "@/locales";
import {
  copyLabel,
  createLabel,
  DRAFT_LABEL_GROUPS,
  validateTemplate,
  type DraftLabelGroup,
  type EditorIssue,
} from "./editor-model";
import {
  isEmbodiedIntelligenceScene,
  type EditorTabKey,
} from "./embodied-scene";

/** 三个分组各自记住当前选择，切换页签不丢已选标签。 */
function emptySelection(): Record<DraftLabelGroup, string> {
  return { labels: "", globalLabels: "", actionSegments: "" };
}

/** 暂存行按分组隔离，重载模板时整表清空。 */
function emptyPending(): Record<DraftLabelGroup, TemplateLabel[]> {
  return { labels: [], globalLabels: [], actionSegments: [] };
}

/** 统一持有编辑草稿与成功保存的基线；所有标签操作只修改本地草稿。 */
export function useTemplateEditor() {
  const draft = ref<LabelTemplateDetail>();
  const baseline = shallowRef<LabelTemplateDetail>();
  const tools = shallowRef<TemplateTool[]>([]);
  const loading = ref(false);
  const saving = ref(false);
  const loadError = ref("");
  const saveError = ref("");
  const issue = ref<EditorIssue>();
  const activeTab = ref<EditorTabKey>("labels");
  const modelLabels = shallowRef<TemplateModelLabel[]>([]);
  const modelLoading = ref(false);
  const modelLoadError = ref("");
  let modelLoaded = false;
  let modelRequestId = 0;
  const selectedIds = ref(emptySelection());
  // 新增行与可保存草稿隔离；仅左侧确认后进入对应标签分组。
  const pendingLabels = ref(emptyPending());
  let requestId = 0;

  /** 页面 Tab 与标签分组分开，模型页不作为草稿数组的索引。 */
  const labelGroup = computed(
    (): DraftLabelGroup =>
      activeTab.value === "globalLabels" || activeTab.value === "actionSegments"
        ? activeTab.value
        : "labels",
  );
  /** 三个分组各自记住选择，切换时直接读取同一草稿，不重建表单数据。 */
  const visibleLabels = computed(() => draft.value?.[labelGroup.value] ?? []);
  /** 三组各自保留暂存输入，切换 Tab 不把未确认标签带入详情或模型页。 */
  const visiblePendingLabels = computed(
    () => pendingLabels.value[labelGroup.value],
  );
  /** 删除后通过更新选中 ID 选择邻近项，表单不继续引用已删除标签。 */
  const selectedLabel = computed(() =>
    visibleLabels.value.find(
      (label) => label.id === selectedIds.value[labelGroup.value],
    ),
  );

  /** 模型候选独立加载，失败不阻断其他标签编辑；重试及切模板丢弃旧响应。 */
  async function loadModelLabels() {
    if (!draft.value || modelLoading.value || saving.value) return;
    const current = ++modelRequestId;
    const typeId = draft.value.typeId;
    modelLoading.value = true;
    modelLoadError.value = "";
    try {
      const candidates = await getLabelTemplateModelLabelsApi(typeId);
      if (current !== modelRequestId) return;
      modelLabels.value = candidates;
      modelLoaded = true;
    } catch (error) {
      if (current === modelRequestId) {
        modelLoadError.value =
          error instanceof Error
            ? error.message
            : i18n.global.t("labelTemplate.editor.matching.loadFailed");
        message.error(modelLoadError.value);
      }
    } finally {
      if (current === modelRequestId) modelLoading.value = false;
    }
  }

  // 仅在进入已开启的模型页时取候选，关闭和切 Tab 不清关系；卸载时 Vue 自动移除监听。
  watch(
    () => [activeTab.value, draft.value?.modelMatched],
    () => {
      if (
        activeTab.value === "models" &&
        draft.value?.modelMatched &&
        !modelLoaded
      )
        void loadModelLabels();
    },
  );

  /** 接受成功响应的独立副本；请求失败不会覆盖上一次成功基线或当前输入。 */
  function acceptDetail(detail: LabelTemplateDetail) {
    baseline.value = utils.cloneDeep(detail);
    draft.value = utils.cloneDeep(detail);
    repairSelection();
  }

  /** JSON 整体替换或保存回显后修复失效选择，不触碰尚未确认的新增行。 */
  function repairSelection() {
    const detail = draft.value;
    if (!detail) return;
    for (const group of DRAFT_LABEL_GROUPS) {
      if (
        !detail[group].some((label) => label.id === selectedIds.value[group])
      ) {
        selectedIds.value[group] = detail[group][0]?.id ?? "";
      }
    }
  }

  /** 应用已通过结构校验的 JSON 可编辑字段；只读元数据和成功保存基线保持独立。 */
  function applyJsonDraft(input: SaveLabelTemplateInput) {
    if (!draft.value || saving.value || loading.value) return;
    const {
      name,
      modelMatched,
      labels,
      globalLabels,
      actionSegments,
      mappings,
    } = input;
    draft.value = {
      ...draft.value,
      ...utils.cloneDeep({
        name,
        modelMatched,
        labels,
        globalLabels,
        actionSegments,
        mappings,
      }),
    };
    issue.value = undefined;
    saveError.value = "";
    repairSelection();
  }

  /** 路由 ID 变化或重试时读取详情和工具，过期响应与卸载后的响应均不落地。 */
  async function load(id: string) {
    const current = ++requestId;
    modelRequestId += 1;
    modelLabels.value = [];
    modelLoaded = false;
    modelLoading.value = false;
    modelLoadError.value = "";
    loading.value = true;
    saving.value = false;
    loadError.value = "";
    saveError.value = "";
    issue.value = undefined;
    draft.value = undefined;
    baseline.value = undefined;
    tools.value = [];
    selectedIds.value = emptySelection();
    pendingLabels.value = emptyPending();
    activeTab.value = "labels";
    try {
      const detail = await getLabelTemplateDetailApi(id);
      const candidates = await getLabelTemplateToolsApi(detail.typeId);
      if (current !== requestId) return;
      tools.value = candidates;
      acceptDetail(detail);
      // 具身场景默认进入第一项操作片段，其他场景仍从自定义标签开始。
      if (isEmbodiedIntelligenceScene(detail.typeId))
        activeTab.value = "actionSegments";
    } catch (error) {
      if (current === requestId) {
        loadError.value =
          error instanceof Error
            ? error.message
            : i18n.global.t("labelTemplate.editor.loadFailed");
        message.error(loadError.value);
      }
    } finally {
      if (current === requestId) loading.value = false;
    }
  }

  /** 新增暂存行避开本组已确认及暂存颜色，确认前不参与计数、映射和保存。 */
  function addLabel() {
    if (!draft.value || saving.value || activeTab.value === "models") return;
    pendingLabels.value[labelGroup.value].push(
      createLabel(labelGroup.value === "globalLabels", [
        ...draft.value[labelGroup.value],
        ...pendingLabels.value[labelGroup.value],
      ]),
    );
  }

  /** 左侧确认后才复制进入模板草稿并选中；工具等配置继续由整页保存校验。 */
  function confirmLabel(id: string) {
    if (!draft.value || saving.value || activeTab.value === "models") return;
    const group = labelGroup.value;
    const label = pendingLabels.value[group].find((item) => item.id === id);
    if (!label?.name.trim()) return;
    draft.value[group].push(
      utils.cloneDeep({ ...label, name: label.name.trim() }),
    );
    pendingLabels.value[group] = pendingLabels.value[group].filter(
      (item) => item.id !== id,
    );
    selectedIds.value[group] = id;
  }

  /** 丢弃暂存行不触碰正式草稿、选中标签或已配置映射。 */
  function removePendingLabel(id: string) {
    if (saving.value || activeTab.value === "models") return;
    const group = labelGroup.value;
    pendingLabels.value[group] = pendingLabels.value[group].filter(
      (item) => item.id !== id,
    );
  }

  /** 三类标签均可复制；名称跨分组避重，底层重建属性及枚举标识。 */
  function duplicateLabel(id: string) {
    if (!draft.value || saving.value || activeTab.value === "models") return;
    const labels = draft.value[labelGroup.value];
    const source = labels.find((label) => label.id === id);
    if (!source) return;
    const copied = copyLabel(source);
    const baseName = `${source.name}${i18n.global.t("labelTemplate.copySuffix")}`;
    const names = new Set(
      DRAFT_LABEL_GROUPS.flatMap((group) =>
        draft.value![group].map((label) => label.name.trim()),
      ),
    );
    copied.name = baseName;
    let suffix = 2;
    while (names.has(copied.name.trim()))
      copied.name = `${baseName}${suffix++}`;
    labels.push(copied);
    selectedIds.value[labelGroup.value] = copied.id;
  }

  /** 删除仅作用于草稿，同时解除相关映射，保存前不会改变列表数据。 */
  function removeLabel(id: string) {
    if (!draft.value || saving.value || activeTab.value === "models") return;
    const group = labelGroup.value;
    const labels = draft.value[group];
    const index = labels.findIndex((label) => label.id === id);
    draft.value[group] = labels.filter((label) => label.id !== id);
    draft.value.mappings = draft.value.mappings.filter(
      (mapping) => mapping.labelId !== id,
    );
    if (selectedIds.value[group] === id) {
      selectedIds.value[group] =
        draft.value[group][Math.max(0, index - 1)]?.id ?? "";
    }
    if (issue.value?.labelId === id) issue.value = undefined;
  }

  /** 校验全部标签并选择首个错误；防重入，失败保留草稿，成功只接受返回值。 */
  async function save(): Promise<boolean> {
    if (!draft.value || saving.value || loading.value) return false;
    saveError.value = "";
    issue.value = validateTemplate(draft.value, tools.value);
    if (issue.value) {
      message.error(i18n.global.t(issue.value.messageKey));
      if (issue.value.labelId && issue.value.group) {
        const group = issue.value.group;
        selectedIds.value[group] = issue.value.labelId;
        activeTab.value = group;
      }
      return false;
    }
    saving.value = true;
    const current = requestId;
    const {
      id,
      name,
      labels,
      globalLabels,
      actionSegments,
      modelMatched,
      mappings,
    } = draft.value;
    // 开启时提交仍存在的映射；关闭保存清空关系，未保存前仍可在草稿中恢复。
    const selectedMappings = modelMatched
      ? mappings.filter(
          (mapping) =>
            mapping.modelLabelId &&
            [...labels, ...globalLabels, ...actionSegments].some(
              (label) => label.id === mapping.labelId,
            ),
        )
      : [];
    try {
      const detail = await saveLabelTemplateApi(
        id,
        utils.cloneDeep({
          name,
          labels,
          globalLabels,
          actionSegments,
          modelMatched,
          mappings: selectedMappings,
        }),
      );
      if (current !== requestId) return false;
      acceptDetail(detail);
      return true;
    } catch (error) {
      if (current === requestId) {
        saveError.value =
          error instanceof Error
            ? error.message
            : i18n.global.t("labelTemplate.editor.saveFailed");
        message.error(saveError.value);
      }
      return false;
    } finally {
      if (current === requestId) saving.value = false;
    }
  }

  /** 组件卸载时失效在途详情和保存响应，无全局监听需要额外移除。 */
  onBeforeUnmount(() => {
    requestId += 1;
    modelRequestId += 1;
  });
  return {
    draft,
    baseline,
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
    load,
    loadModelLabels,
    addLabel,
    confirmLabel,
    removePendingLabel,
    duplicateLabel,
    removeLabel,
    applyJsonDraft,
    save,
  };
}
