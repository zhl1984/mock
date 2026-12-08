<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  CommentOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  CaretDownOutlined,
  CaretRightOutlined,
  MessageOutlined,
  ScanOutlined,
  WarningOutlined,
  ProfileOutlined,
} from "@ant-design/icons-vue";
import {
  type ImageValidationIssue,
  validateAnnotationObjectNames,
} from "../validation";
import type {
  AnnotationChoiceField,
  ImageAnnotationComment,
  ImageAnnotationResult,
} from "../types";
import { createInitialImageAnnotationComments } from "../mock-data";
import AnnotationDetailPanel from "./AnnotationDetailPanel.vue";
import AnnotationObjectToolIcon from "./AnnotationObjectToolIcon.vue";
import AnnotationValidationList from "./AnnotationValidationList.vue";
import AnnotationFunctionPanel from "./AnnotationFunctionPanel.vue";
import AnnotationPanelDock from "./AnnotationPanelDock.vue";
import AnnotationPanelHeader from "./AnnotationPanelHeader.vue";
import AnnotationPanelSearch from "./AnnotationPanelSearch.vue";
import AnnotationPanelDivider from "./AnnotationPanelDivider.vue";
import AnnotationPanelModeButton from "./AnnotationPanelModeButton.vue";
import { useFunctionPanels, type FunctionPanelTab } from "../useFunctionPanels";
import type { FloatingPanelState } from "../useFloatingPanel";
import { useDraggableDetailPanel } from "../useDraggableDetailPanel";
import { useDockedPanelHeights } from "../useDockedPanelHeights";
import { IMAGE_ANNOTATION_LABELS } from "../labelColors";
import { useAnnotationLabelColors } from "../useAnnotationLabelColors";
import {
  filterReviewComments,
  groupReviewComments,
  type ReviewCommentCard,
} from "../reviewComments";

const { t } = useI18n();
const { getColor: getImageAnnotationLabelColor } = useAnnotationLabelColors();
const props = defineProps<{
  dockable?: boolean;
  resizable?: boolean;
  canvasElement?: HTMLElement;
  light?: boolean;
  results: ImageAnnotationResult[];
  labelOptions?: string[];
  choiceFields?: readonly AnnotationChoiceField[];
  existingResultNames?: string[];
  comments?: ImageAnnotationComment[];
  hideCommentObjectNames?: boolean;
  hideObjectCommentEditor?: boolean;
  isQualityMode?: boolean;
  externalDetails?: boolean;
  readonly?: boolean;
  activeReviewId?: string;
  currentReviewer?: string;
  storageBusy?: boolean;
  showValidation?: boolean;
  validationIssues?: ImageValidationIssue[];
  selectedResultId?: string;
  showAttributeSync?: boolean;
  showTrackId?: boolean;
  attributeSyncDisabled?: boolean;
  qualityComment?: {
    reason: string;
    type: "must-fix" | "suggestion";
  };
}>();
const emit = defineEmits<{
  resizeStart: [event: PointerEvent];
  select: [resultId: string];
  panelOpenChange: [open: boolean];
  qualityComment: [resultId: string];
  commentSelect: [labelName: string];
  commentPointSelect: [point: NonNullable<ImageAnnotationComment["point"]>];
  validationSelect: [resultId: string];
  qualityCommentUpdate: [
    patch: { reason?: string; type?: "must-fix" | "suggestion" },
  ];
  qualityCommentSave: [];
  sampleComment: [];
  deleteComment: [commentId: string];
  deleteResult: [resultId: string];
  visibilityChange: [resultId: string];
  groupVisibilityChange: [label: string];
  updateResult: [patch: Partial<ImageAnnotationResult>];
  attributeSync: [];
}>();
type PanelTab = FunctionPanelTab;
const {
  activeTab,
  unfixedActiveTab,
  panels,
  railTabs,
  dockedOpen: panelOpen,
  frontTab,
  open: openPanel,
  close: closePanel,
  setMode,
} = useFunctionPanels(
  () => Boolean(props.showValidation),
  () => Boolean(props.dockable),
);
const floatingStates = reactive<Record<PanelTab, FloatingPanelState>>({
  results: { manualSize: false },
  comments: { manualSize: false },
  validation: { manualSize: false },
  attributes: { manualSize: false },
});
const dock = ref<InstanceType<typeof AnnotationPanelDock>>();
const stackRoot = computed(() => dock.value?.stackElement);
const dockedKeys = computed(() =>
  panels.value
    .filter((pane) => pane.mode !== "floating")
    .map((pane) => (pane.mode === "unfixed" ? "unfixed" : pane.tab)),
);
const {
  heights,
  start: startHeightResize,
  handleKeydown: handleHeightKeydown,
} = useDockedPanelHeights(stackRoot, () => dockedKeys.value);
// 布局只为停靠面板预留横向空间，悬窗不占用画布宽度。
watch(panelOpen, (open) => emit("panelOpenChange", open), { immediate: true });
// 属性面板的显隐独立于对象选择，关闭后仍可继续操作当前对象。
const detailOpen = ref(false);
const keywords = ref<Record<PanelTab, string>>({
  results: "",
  comments: "",
  validation: "",
  attributes: "",
});
// 页面提供全样本校验结果；独立使用面板时从传入对象实时推导。
const validationIssues = computed(() =>
  props.showValidation
    ? (props.validationIssues ?? validateAnnotationObjectNames(props.results))
    : [],
);
// 角标始终显示全部异常数，搜索仅过滤下面的列表。
const validationCount = computed(() => validationIssues.value.length);
const panelDescriptors = computed(() =>
  panels.value.map((panel) => ({
    ...panel,
    heightStyle:
      props.dockable && panel.mode !== "floating"
        ? {
            height: `${heights.value[panel.mode === "unfixed" ? "unfixed" : panel.tab] ?? 200}px`,
            flex: "0 0 auto",
          }
        : undefined,
    splitIndex:
      panel.mode === "floating"
        ? -1
        : dockedKeys.value.indexOf(
            panel.mode === "unfixed" ? "unfixed" : panel.tab,
          ) - 1,
    title:
      panel.tab === "validation"
        ? t("imageAnnotationValidation.title")
        : panel.tab === "attributes"
          ? t("imageAnnotationWorkbench.panelMode.attributes")
          : panel.tab === "results"
            ? "标注对象"
            : "审核批注",
    searchLabel:
      panel.tab === "validation"
        ? t("imageAnnotationValidation.search")
        : panel.tab === "results"
          ? "搜索标签名称"
          : "搜索批注",
    placeholder:
      panel.tab === "validation"
        ? t("imageAnnotationValidation.placeholder")
        : panel.tab === "results"
          ? "请输入对象名称"
          : t("imageAnnotationWorkbench.commentPlaceholder"),
    closeLabel:
      panel.tab === "validation"
        ? t("imageAnnotationValidation.close")
        : panel.tab === "attributes"
          ? "关闭对象属性"
          : panel.tab === "results"
            ? "关闭标注对象面板"
            : "关闭审核批注面板",
  })),
);
const railDescriptors = computed(() =>
  [
    { tab: "results" as const, title: "标注对象", icon: ScanOutlined },
    {
      tab: "attributes" as const,
      title: t("imageAnnotationWorkbench.panelMode.attributes"),
      icon: ProfileOutlined,
    },
    { tab: "comments" as const, title: "审核批注", icon: MessageOutlined },
    {
      tab: "validation" as const,
      title: t("imageAnnotationValidation.title"),
      icon: WarningOutlined,
      count: validationCount.value,
    },
  ].filter((item) => railTabs.value.includes(item.tab)),
);
// 样本恢复和新增批注会整体替换父级数组；显式空数组不能回落到预置批注。
const commentItems = computed(
  () => props.comments ?? createInitialImageAnnotationComments(),
);
// 页面传入所有帧中的对象名，避免隐藏对象或未标注当前帧时被误判为删除。
const existingResultNames = computed(
  () =>
    new Set(
      props.existingResultNames ??
        props.results.map(
          (result) => result.labelName ?? `${result.label}${result.order}`,
        ),
    ),
);
/** 样本和画布点位批注独立于标签对象。 */
function isCommentTargetDeleted(comment: ImageAnnotationComment): boolean {
  return (
    !comment.point &&
    comment.labelName !== t("imageAnnotationWorkbench.sampleName") &&
    !existingResultNames.value.has(comment.labelName)
  );
}
const expandedLabels = ref<Record<string, boolean>>({});
const globalTagsExpanded = ref(false);
const panelRoot = computed(() => dock.value?.element);
const detailSlot = ref<HTMLElement>();
const {
  style: detailStyle,
  dragging: detailDragging,
  start: startDetailDrag,
} = useDraggableDetailPanel(() => props.canvasElement, detailSlot);
const labels = computed(() => [
  ...new Set(
    props.results
      .filter((result) => !result.isGlobalTag)
      .map((result) => result.label),
  ),
]);
const globalTags = computed(() =>
  props.results.filter((result) => result.isGlobalTag),
);
const filteredResults = computed(() => {
  const normalizedKeyword = keywords.value.results.trim().toLowerCase();
  return props.results.filter((result) => {
    return (
      !normalizedKeyword ||
      result.label.toLowerCase().includes(normalizedKeyword)
    );
  });
});
const groupedResults = computed(() =>
  labels.value
    .map((label) => ({
      label,
      color: getImageAnnotationLabelColor(
        props.results.find(
          (result) => !result.isGlobalTag && result.label === label,
        ) ?? label,
      ),
      results: filteredResults.value.filter((result) => result.label === label),
    }))
    .filter((group) => group.results.length),
);
const selectedResult = computed(() =>
  props.results.find((result) => result.id === props.selectedResultId),
);
// 顺序沿用派生线保存的来源顺序，隐藏的基线也保留在属性面板中。
const baselines = computed(() => {
  const result = selectedResult.value;
  const single = result?.singleCenterLineSource;
  const ids = single
    ? [single.boundaryId]
    : ((result?.centerLineSource ?? result?.guideLineSource)?.boundaryIds ??
      []);
  return ids.flatMap((id) => {
    const baseline = props.results.find((item) => item.id === id);
    return baseline ? [baseline] : [];
  });
});
// 医疗传入自身标签；2D默认选项保持原样。
const labelOptions = computed(
  () => props.labelOptions ?? IMAGE_ANNOTATION_LABELS,
);
// 先按审核归组再搜索，避免同次审核的多个对象生成重复卡片头部。
const reviewCards = computed(() => groupReviewComments(commentItems.value));
// 当前批次由样本快照明确指定，历史首卡不能因模式或排序变化进入审核中。
const reviewingCard = computed(() =>
  props.activeReviewId
    ? reviewCards.value.find((card) => card.id === props.activeReviewId)
    : undefined,
);
const filteredReviewCards = computed<
  Array<ReviewCommentCard & { isReviewing: boolean }>
>(() => {
  const cards = filterReviewComments(
    reviewCards.value,
    keywords.value.comments,
  ).map((card) => ({
    ...card,
    // 搜索只影响展示，不改变正在进行的审核批次。
    isReviewing: Boolean(
      props.isQualityMode && card.id === reviewingCard.value?.id,
    ),
  }));
  if (!props.isQualityMode) return cards;
  const currentCard = cards.find((card) => card.isReviewing);
  if (currentCard)
    return [currentCard, ...cards.filter((card) => !card.isReviewing)];
  // 搜索时仅保留命中的批注；空卡片只用于未搜索的审核列表，不写入样本数据。
  if (keywords.value.comments.trim()) return cards;
  return [
    {
      id: "current-review-placeholder",
      createdAtDisplay: "",
      reviewer: props.currentReviewer ?? "",
      comments: [],
      isReviewing: true,
    },
    ...cards,
  ];
});

/** 仅允许删除审核中卡片的批注；历史记录和存储期间不触发操作。 */
function handleCommentDelete(commentId: string): void {
  if (!props.isQualityMode || props.storageBusy) return;
  if (
    !reviewingCard.value?.comments.some((comment) => comment.id === commentId)
  )
    return;
  emit("deleteComment", commentId);
}

/** 三类内容共用右侧区域；切换只改变展示，不改标注与审核快照。 */
function handleTabChange(tab: PanelTab): void {
  openPanel(tab);
}
/** 供审核工具栏直接打开审核批注内容区。 */
function openComments(): void {
  handleTabChange("comments");
}
/** 定位对象行，可保留触发区域的键盘焦点；仅显式请求才打开属性。 */
async function focusResult(
  result: ImageAnnotationResult,
  options?: {
    preserveTab?: boolean;
    openDetail?: boolean;
    preserveFocus?: boolean;
  },
): Promise<void> {
  if (options?.openDetail) {
    if (props.dockable) openPanel("attributes");
    else detailOpen.value = true;
  }
  keywords.value.results = "";
  if (result.isGlobalTag) {
    globalTagsExpanded.value = true;
  } else {
    expandedLabels.value = { ...expandedLabels.value, [result.label]: true };
  }
  // 创建或显式编辑优先打开属性；普通选择继续保留当前功能。
  if (!(options?.openDetail && props.dockable)) {
    if (options?.preserveTab) {
      if (!panelOpen.value) openPanel(activeTab.value ?? "results");
    } else handleTabChange("results");
  }
  await nextTick();
  // Esc 或切换移动工具可能在等待渲染期间取消选择，不再把焦点交还旧对象。
  if (props.selectedResultId !== result.id) return;
  const resultButton = [
    ...(panelRoot.value?.querySelectorAll<HTMLElement>("[data-result-id]") ??
      []),
    ...(props.canvasElement?.querySelectorAll<HTMLElement>(
      "[data-result-id]",
    ) ?? []),
  ].find((element) => element.dataset.resultId === result.id);
  if (!options?.preserveFocus) resultButton?.focus({ preventScroll: true });
  resultButton?.scrollIntoView?.({ block: "nearest" });
}
/** 关闭内容面板时同步清除详情，避免关闭后仍有悬空详情区。 */
function handlePanelClose(tab: PanelTab): void {
  closePanel(tab);
  // 医疗共用组件保留旧的关闭即取消选择行为；2D布局操作不修改选择。
  if (!props.dockable) emit("select", "");
}
/** 仅隐藏对象属性及占位，保留画布、列表和时间轴的对象选择。 */
function handlePanelCloseDetail(): void {
  detailOpen.value = false;
}
/** 仅为当前选中对象切换属性，保留选择和功能页签。 */
function toggleObjectDetail(): void {
  if (!selectedResult.value) return;
  if (props.dockable) {
    if (panels.value.some((pane) => pane.tab === "attributes"))
      closePanel("attributes");
    else openPanel("attributes");
  } else detailOpen.value = !detailOpen.value;
}
/** 标签分组默认展开，用户折叠状态只保留在当前工作台会话。 */
function isGroupExpanded(label: string): boolean {
  return expandedLabels.value[label] !== false;
}
/** 分组图标反映该标签下是否仍有可见对象。 */
function isGroupVisible(label: string): boolean {
  return props.results.some(
    (result) => result.label === label && result.visible,
  );
}
/** 切换单个标签分组的展开状态，不改变其中对象数据。 */
function handleGroupToggle(label: string): void {
  expandedLabels.value = {
    ...expandedLabels.value,
    [label]: !isGroupExpanded(label),
  };
}
/** 切换底部全局标签组，默认折叠以减少对普通标注结果的干扰。 */
function handleGlobalTagsToggle(): void {
  globalTagsExpanded.value = !globalTagsExpanded.value;
}
/** 对象及全局标签的普通选择均保留属性面板显隐。 */
function handleSelect(resultId: string): void {
  emit("select", resultId);
}
/** 同一对象重复编辑切换面板显隐；切换对象时展示新对象属性并保留选择。 */
function handleResultEdit(resultId: string): void {
  if (props.storageBusy) return;
  const wasSelected = props.selectedResultId === resultId;
  const wasOpen = panels.value.some((pane) => pane.tab === "attributes");
  // 先同步选择，避免父级定位回调把刚打开的非固定属性页切回对象列表。
  emit("select", resultId);
  if (props.dockable) {
    if (wasOpen && wasSelected) closePanel("attributes");
    else openPanel("attributes");
  } else
    detailOpen.value = !(
      detailOpen.value && props.selectedResultId === resultId
    );
}
/** 点击可见图标只切换当前对象，避免改变其余标注的展示状态。 */
function handleVisibilityChange(event: MouseEvent, resultId: string): void {
  event.stopPropagation();
  emit("visibilityChange", resultId);
}
/** 独立操作按钮不触发行选择；只允许标注模式且存储空闲时删除。 */
function handleResultDelete(resultId: string): void {
  if (props.readonly || props.isQualityMode || props.storageBusy) return;
  emit("deleteResult", resultId);
}
/** 批量切换分组下所有对象的可见状态。 */
function handleGroupVisibilityChange(label: string): void {
  emit("groupVisibilityChange", label);
}
/** 将详情面板中的字段变更交由工作台统一写入当前对象。 */
function handleResultUpdate(patch: Partial<ImageAnnotationResult>): void {
  if (props.readonly) return;
  emit("updateResult", patch);
}
/** 从对象属性底部按钮打开当前选中对象的审核批注弹窗。 */
function handleQualityCommentOpen(): void {
  if (!props.selectedResultId) return;
  emit("qualityComment", props.selectedResultId);
}
/** 将内嵌审核批注输入同步到工作台。 */
function handleQualityCommentUpdate(patch: {
  reason?: string;
  type?: "must-fix" | "suggestion";
}): void {
  emit("qualityCommentUpdate", patch);
}
/** 保存内嵌审核批注并复用工作台的持久化逻辑。 */
function handleQualityCommentSave(): void {
  emit("qualityCommentSave");
}
/** 点击审核评论对象名称，交由工作台定位对应标注对象。 */
function handleCommentSelect(comment: ImageAnnotationComment): void {
  if (comment.point) emit("commentPointSelect", comment.point);
  else emit("commentSelect", comment.labelName);
}
/** 提交校验拦截时仅打开异常功能，保留当前选择。 */
function openValidation(): void {
  openPanel("validation");
}
defineExpose({ focusResult, openComments, openValidation, toggleObjectDetail });
</script>

<template>
  <AnnotationPanelDock
    ref="dock"
    :open="panelOpen"
    :dockable="dockable"
    :resizable="resizable"
    :light="light"
    :active-tab="unfixedActiveTab"
    :tabs="railDescriptors"
    label="标注对象面板"
    tabs-label="标注面板页签"
    @resize-start="emit('resizeStart', $event)"
    @select="handleTabChange"
  >
    <template #detail>
      <div
        v-if="
          !dockable && selectedResult && panelDescriptors.length && detailOpen
        "
        ref="detailSlot"
        class="arp-detail-slot"
        :class="{ 'arp-detail-slot--dragging': detailDragging }"
        :style="detailStyle"
      >
        <AnnotationDetailPanel
          :light="props.light"
          :result="selectedResult"
          :baselines="baselines"
          :label-options="labelOptions"
          :choice-fields="choiceFields"
          :is-global-tag="selectedResult.isGlobalTag"
          :is-quality-mode="props.isQualityMode"
          :readonly="props.readonly"
          :hide-object-comment-editor="hideObjectCommentEditor"
          :show-quality-comment-action="
            props.isQualityMode && !hideObjectCommentEditor
          "
          :quality-comment="props.qualityComment"
          :storage-busy="props.storageBusy"
          :required-object-name="props.showValidation"
          :show-attribute-sync="props.showAttributeSync"
          :show-track-id="props.showTrackId"
          :attribute-sync-disabled="props.attributeSyncDisabled"
          @attribute-sync="emit('attributeSync')"
          @drag-start="startDetailDrag"
          @close="handlePanelCloseDetail"
          @quality-comment="handleQualityCommentOpen"
          @quality-comment-update="handleQualityCommentUpdate"
          @quality-comment-save="handleQualityCommentSave"
          @update="handleResultUpdate"
          @baseline-visibility-change="emit('visibilityChange', $event)"
        >
          <template v-if="$slots.attributes" #attributes="slotProps">
            <slot name="attributes" v-bind="slotProps" />
          </template>
        </AnnotationDetailPanel>
      </div>
    </template>
    <template #default>
      <template v-for="pane in panelDescriptors" :key="pane.tab">
        <AnnotationPanelDivider
          v-if="dockable && pane.splitIndex >= 0"
          :label="t('imageAnnotationWorkbench.panelMode.resizeHeight')"
          @resize-start="startHeightResize($event, pane.splitIndex)"
          @resize-key="handleHeightKeydown($event, pane.splitIndex)"
        />
        <AnnotationFunctionPanel
          :docked-style="pane.heightStyle"
          :mode="pane.mode"
          :title="pane.title"
          :canvas-element="canvasElement"
          :front="frontTab === pane.tab"
          :light="light"
          :dockable="dockable"
          :floating-state="floatingStates[pane.tab]"
          @activate="frontTab = pane.tab"
        >
          <div
            v-if="pane.tab === 'attributes' && selectedResult"
            class="arp-content arp-attributes-pane"
          >
            <AnnotationDetailPanel
              :light="light"
              :result="selectedResult"
              :baselines="baselines"
              :label-options="labelOptions"
              :choice-fields="choiceFields"
              :is-global-tag="selectedResult.isGlobalTag"
              :is-quality-mode="isQualityMode"
              :readonly="readonly"
              :hide-object-comment-editor="hideObjectCommentEditor"
              :show-quality-comment-action="
                isQualityMode && !hideObjectCommentEditor
              "
              :quality-comment="qualityComment"
              :storage-busy="storageBusy"
              :required-object-name="showValidation"
              :show-attribute-sync="showAttributeSync"
              :show-track-id="showTrackId"
              :attribute-sync-disabled="attributeSyncDisabled"
              @attribute-sync="emit('attributeSync')"
              @close="handlePanelClose('attributes')"
              @quality-comment="handleQualityCommentOpen"
              @quality-comment-update="handleQualityCommentUpdate"
              @quality-comment-save="handleQualityCommentSave"
              @update="handleResultUpdate"
              @baseline-visibility-change="emit('visibilityChange', $event)"
            >
              <template #header-actions>
                <AnnotationPanelModeButton
                  class="arp-attribute-mode-button"
                  :mode="pane.mode"
                  :title="pane.title"
                  :light="light"
                  @change="setMode('attributes', $event)"
                />
              </template>
              <template v-if="$slots.attributes" #attributes="slotProps"
                ><slot name="attributes" v-bind="slotProps"
              /></template>
            </AnnotationDetailPanel>
          </div>
          <div v-else class="arp-content">
            <AnnotationPanelHeader
              :title="pane.title"
              :close-label="pane.closeLabel"
              close-title="关闭"
              @close="handlePanelClose(pane.tab)"
              ><template #before-actions>
                <button
                  v-if="isQualityMode && pane.tab === 'comments'"
                  class="arp-sample-comment"
                  type="button"
                  :title="t('imageAnnotationWorkbench.sampleComment')"
                  :aria-label="t('imageAnnotationWorkbench.sampleComment')"
                  :disabled="storageBusy"
                  @click="emit('sampleComment')"
                >
                  <CommentOutlined />
                </button> </template
              ><template #actions
                ><AnnotationPanelModeButton
                  v-if="dockable"
                  class="arp-mode-button"
                  :mode="pane.mode"
                  :title="pane.title"
                  :light="light"
                  @change="setMode(pane.tab, $event)" /></template
            ></AnnotationPanelHeader>
            <AnnotationPanelSearch
              v-if="pane.tab !== 'attributes'"
              v-model="keywords[pane.tab]"
              :label="pane.searchLabel"
              :placeholder="pane.placeholder"
              :show-filter="pane.tab !== 'validation'"
              filter-label="筛选"
              filter-title="筛选（暂未开放）"
            />

            <div v-if="pane.tab === 'attributes'" class="arp-attributes-empty">
              {{ t("imageAnnotationTimeline.noObject") }}
            </div>
            <template v-else-if="pane.tab === 'results'">
              <div class="arp-list">
                <div v-if="groupedResults.length" class="arp-groups-scroll">
                  <section
                    v-for="group in groupedResults"
                    :key="group.label"
                    class="arp-group"
                  >
                    <h3>
                      <span
                        class="arp-group-dot"
                        :style="{
                          backgroundColor: group.color,
                        }"
                      />{{ group.label }}
                      <em>({{ group.results.length }})</em>
                      <button
                        type="button"
                        class="arp-group-eye"
                        :aria-label="`${group.label}可见性`"
                        title="切换分组可见性"
                        @click="handleGroupVisibilityChange(group.label)"
                      >
                        <EyeOutlined v-if="isGroupVisible(group.label)" />
                        <EyeInvisibleOutlined v-else />
                      </button>
                      <button
                        type="button"
                        class="arp-group-toggle"
                        :aria-label="`${group.label}${isGroupExpanded(group.label) ? '折叠' : '展开'}`"
                        @click="handleGroupToggle(group.label)"
                      >
                        <CaretDownOutlined
                          v-if="isGroupExpanded(group.label)"
                        /><CaretRightOutlined v-else />
                      </button>
                    </h3>
                    <template v-if="isGroupExpanded(group.label)">
                      <div
                        v-for="result in group.results"
                        :key="result.id"
                        class="arp-result-row"
                      >
                        <button
                          type="button"
                          class="arp-result"
                          :data-result-id="result.id"
                          :class="{
                            'arp-result--selected':
                              result.id === selectedResultId,
                          }"
                          @click="handleSelect(result.id)"
                        >
                          <AnnotationObjectToolIcon
                            :shape="result.shape"
                            :color="getImageAnnotationLabelColor(result)"
                          />
                          <span class="arp-result-name font-sm"
                            >{{ result.label }}{{ result.order }}</span
                          ><span
                            class="arp-result-source font-xs"
                            :class="{
                              'arp-result-source--ai': result.isAiSuggestion,
                              'arp-result-source--manual':
                                !result.isAiSuggestion,
                            }"
                            ><template v-if="result.isAiSuggestion"
                              ><span>A</span><span>I</span></template
                            ><template v-else
                              ><span>人</span><span>工</span></template
                            ></span
                          >
                          <EyeOutlined
                            v-if="result.visible"
                            class="arp-visible"
                            @click="handleVisibilityChange($event, result.id)"
                          /><EyeInvisibleOutlined
                            v-else
                            class="arp-visible"
                            @click="handleVisibilityChange($event, result.id)"
                          />
                        </button>
                        <button
                          type="button"
                          class="arp-result-edit font-sm"
                          :disabled="props.storageBusy"
                          :title="t('imageAnnotationWorkbench.editResult')"
                          :aria-label="`${t('imageAnnotationWorkbench.editResult')} ${result.label}${result.order}`"
                          @click="handleResultEdit(result.id)"
                        >
                          <EditOutlined />
                        </button>
                        <button
                          v-if="!props.isQualityMode"
                          type="button"
                          class="arp-result-delete font-sm"
                          :disabled="props.readonly || props.storageBusy"
                          :title="t('imageAnnotationWorkbench.deleteResult')"
                          :aria-label="`${t('imageAnnotationWorkbench.deleteResult')} ${result.label}${result.order}`"
                          @click="handleResultDelete(result.id)"
                        >
                          <DeleteOutlined />
                        </button>
                      </div>
                    </template>
                  </section>
                </div>
                <a-empty
                  v-else
                  class="arp-empty"
                  description="暂无匹配的标注对象"
                />
                <section
                  v-if="globalTags.length"
                  class="arp-global-group"
                  :class="{ 'arp-global-group--expanded': globalTagsExpanded }"
                >
                  <button
                    type="button"
                    class="arp-global-header"
                    :aria-expanded="globalTagsExpanded"
                    @click="handleGlobalTagsToggle"
                  >
                    <span class="arp-group-dot" />
                    <span class="arp-global-title">全局标签</span>
                    <CaretDownOutlined v-if="globalTagsExpanded" />
                    <CaretRightOutlined v-else />
                  </button>
                  <div v-if="globalTagsExpanded" class="arp-global-items">
                    <button
                      v-for="tag in globalTags"
                      :key="tag.id"
                      type="button"
                      class="arp-result arp-global-result"
                      :data-result-id="tag.id"
                      :class="{
                        'arp-result--selected': tag.id === selectedResultId,
                      }"
                      @click="handleSelect(tag.id)"
                    >
                      <AnnotationObjectToolIcon
                        global-tag
                        :color="getImageAnnotationLabelColor(tag)"
                      />
                      <span class="arp-result-name font-sm">{{
                        tag.labelName
                      }}</span>
                    </button>
                  </div>
                </section>
              </div>
            </template>
            <AnnotationValidationList
              v-else-if="pane.tab === 'validation'"
              :keyword="keywords.validation"
              :issues="validationIssues"
              @select="emit('validationSelect', $event)"
            />
            <div v-else class="arp-comments-list">
              <a-empty
                v-if="!filteredReviewCards.length"
                class="arp-empty"
                description="暂无匹配的批注"
              />
              <template v-else>
                <article
                  v-for="card in filteredReviewCards"
                  :key="card.id"
                  class="arp-review-card"
                >
                  <header class="arp-review-header">
                    <span
                      v-if="card.isReviewing"
                      class="arp-review-date font-sm"
                      >{{
                        t("imageAnnotationWorkbench.reviewInProgress")
                      }}</span
                    >
                    <time
                      v-else
                      class="arp-review-date font-sm"
                      :datetime="card.createdAt"
                      :aria-label="t('imageAnnotationWorkbench.reviewDate')"
                      >{{
                        card.createdAtDisplay ||
                        t("imageAnnotationWorkbench.unknownReviewDate")
                      }}</time
                    >
                    <div class="arp-review-reviewer font-sm">
                      <span
                        >{{ t("imageAnnotationWorkbench.reviewer") }}：</span
                      >
                      <span class="arp-review-name">{{
                        card.reviewer ||
                        t("imageAnnotationWorkbench.unknownReviewer")
                      }}</span>
                    </div>
                  </header>
                  <div
                    v-if="!card.comments.length"
                    class="arp-review-empty font-sm"
                  >
                    暂无
                  </div>
                  <section
                    v-for="comment in card.comments"
                    :key="comment.id"
                    class="arp-comment"
                    :class="{
                      'arp-comment--deleted': isCommentTargetDeleted(comment),
                    }"
                    @click="handleCommentSelect(comment)"
                  >
                    <div class="arp-comment-header flex-between">
                      <strong
                        v-if="
                          !comment.point &&
                          (!hideCommentObjectNames ||
                            comment.labelName ===
                              t('imageAnnotationWorkbench.sampleName'))
                        "
                        class="arp-comment-label font-base"
                        >{{ comment.labelName }}</strong
                      >
                      <span
                        class="arp-comment-type font-xs"
                        :class="{
                          'arp-comment-type--must-fix':
                            comment.type === 'must-fix',
                          'arp-comment-type--suggestion':
                            comment.type === 'suggestion',
                        }"
                        >{{
                          t(
                            comment.type === "must-fix"
                              ? "imageAnnotationWorkbench.mustFix"
                              : "imageAnnotationWorkbench.suggestion",
                          )
                        }}</span
                      >
                    </div>
                    <div class="arp-comment-body">
                      <div class="arp-comment-reason font-sm">
                        {{ comment.reason }}
                      </div>
                      <button
                        v-if="card.isReviewing"
                        type="button"
                        class="arp-comment-delete font-sm"
                        :disabled="props.storageBusy"
                        :title="t('imageAnnotationWorkbench.deleteComment')"
                        :aria-label="
                          hideCommentObjectNames
                            ? t('imageAnnotationWorkbench.deleteComment')
                            : `${t('imageAnnotationWorkbench.deleteComment')} ${comment.labelName}`
                        "
                        @click.stop="handleCommentDelete(comment.id)"
                      >
                        <DeleteOutlined />
                      </button>
                    </div>
                  </section>
                </article>
              </template>
            </div>
          </div>
        </AnnotationFunctionPanel>
      </template>
    </template>
  </AnnotationPanelDock>
</template>

<style scoped lang="less">
.arp-detail-slot {
  position: absolute;
  z-index: 1;
  top: 0;
  right: calc(100% + var(--iaw-card-gap, 12px));
  bottom: 0;
  display: flex;
  width: 330px;
  align-items: flex-start;
  /* 卡片高度随内容收起后，剩余透明区域仍允许操作画布。 */
  pointer-events: none;
}
.arp-detail-slot :deep(.annotation-detail-panel) {
  width: 100%;
  min-width: 0;
  flex: 1;
}
.arp-detail-slot--dragging :deep(.adp-header) {
  cursor: grabbing;
}
// 空间不足以并排显示属性与列表时，将属性放在列表上方，保留右侧页签。
@container image-workbench (max-width: 850px) {
  .arp-detail-slot {
    right: calc(
      var(--iaw-function-rail-width, 48px) + var(--iaw-card-gap, 12px)
    );
    width: min(330px, calc(100cqw - 92px));
  }
}
</style>
