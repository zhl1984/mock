<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  CloseCircleOutlined,
  CommentOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  CaretDownOutlined,
  CaretRightOutlined,
  FilterOutlined,
  MessageOutlined,
  ScanOutlined,
  SearchOutlined,
  WarningOutlined,
} from "@ant-design/icons-vue";
import {
  type ImageValidationIssue,
  validateAnnotationObjectNames,
} from "../validation";
import type { ImageAnnotationComment, ImageAnnotationResult } from "../types";
import { createInitialImageAnnotationComments } from "../mock-data";
import AnnotationDetailPanel from "./AnnotationDetailPanel.vue";
import AnnotationValidationList from "./AnnotationValidationList.vue";
import { useDraggableDetailPanel } from "../useDraggableDetailPanel";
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
  canvasElement?: HTMLElement;
  light?: boolean;
  results: ImageAnnotationResult[];
  labelOptions?: string[];
  existingResultNames?: string[];
  comments?: ImageAnnotationComment[];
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
  attributeSyncDisabled?: boolean;
  qualityComment?: {
    reason: string;
    type: "must-fix" | "suggestion";
  };
}>();
const emit = defineEmits<{
  select: [resultId: string];
  panelOpenChange: [open: boolean];
  qualityComment: [resultId: string];
  commentSelect: [labelName: string];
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
type PanelTab = "results" | "comments" | "validation";
const activeTab = ref<PanelTab>("results");
const panelOpen = ref(true);
// 属性面板的显隐独立于对象选择，关闭后仍可继续操作当前对象。
const detailOpen = ref(false);
const keyword = ref("");
// 异常搜索独立保存，切换批注或对象页签不会互相影响。
const validationKeyword = ref("");
// 页面提供全样本校验结果；独立使用面板时从传入对象实时推导。
const validationIssues = computed(() =>
  props.showValidation
    ? (props.validationIssues ?? validateAnnotationObjectNames(props.results))
    : [],
);
// 角标始终显示全部异常数，搜索仅过滤下面的列表。
const validationCount = computed(() => validationIssues.value.length);
const validationCountDisplay = computed(() =>
  validationCount.value > 99 ? "99+" : validationCount.value,
);
const searchKeyword = computed({
  get: () =>
    activeTab.value === "validation" ? validationKeyword.value : keyword.value,
  set: (value: string) => {
    if (activeTab.value === "validation") validationKeyword.value = value;
    else keyword.value = value;
  },
});
const searchLabel = computed(() => {
  if (activeTab.value === "validation")
    return t("imageAnnotationValidation.search");
  return activeTab.value === "results" ? "搜索标签名称" : "搜索批注";
});
const searchPlaceholder = computed(() => {
  if (activeTab.value === "validation")
    return t("imageAnnotationValidation.placeholder");
  return activeTab.value === "results"
    ? "请输入对象名称"
    : t("imageAnnotationWorkbench.commentPlaceholder");
});
const closeLabel = computed(() =>
  activeTab.value === "validation"
    ? t("imageAnnotationValidation.close")
    : "关闭标注对象面板",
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
/** 样本批注独立于标签对象；其余沿用对象定位时的名称关联规则。 */
function isCommentTargetDeleted(comment: ImageAnnotationComment): boolean {
  return (
    comment.labelName !== t("imageAnnotationWorkbench.sampleName") &&
    !existingResultNames.value.has(comment.labelName)
  );
}
const expandedLabels = ref<Record<string, boolean>>({});
const globalTagsExpanded = ref(false);
const panelRoot = ref<HTMLElement>();
const detailSlot = ref<HTMLElement>();
const {
  style: detailStyle,
  dragging: detailDragging,
  start: startDetailDrag,
} = useDraggableDetailPanel(() => props.canvasElement, detailSlot);
const activeContentTitle = computed(() => {
  if (activeTab.value === "validation")
    return t("imageAnnotationValidation.title");
  return activeTab.value === "results" ? "标注对象" : "审核批注";
});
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
  const normalizedKeyword = keyword.value.trim().toLowerCase();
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
  const cards = filterReviewComments(reviewCards.value, keyword.value).map(
    (card) => ({
      ...card,
      // 搜索只影响展示，不改变正在进行的审核批次。
      isReviewing: Boolean(
        props.isQualityMode && card.id === reviewingCard.value?.id,
      ),
    }),
  );
  if (!props.isQualityMode) return cards;
  const currentCard = cards.find((card) => card.isReviewing);
  if (currentCard)
    return [currentCard, ...cards.filter((card) => !card.isReviewing)];
  // 搜索时仅保留命中的批注；空卡片只用于未搜索的审核列表，不写入样本数据。
  if (keyword.value.trim()) return cards;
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
  activeTab.value = tab;
  panelOpen.value = true;
  emit("panelOpenChange", true);
}
/** 供审核工具栏直接打开审核批注内容区。 */
function openComments(): void {
  handleTabChange("comments");
}
/** 聚焦保持属性面板显隐；仅新建或显式编辑入口请求打开。 */
async function focusResult(
  result: ImageAnnotationResult,
  options?: { preserveTab?: boolean; openDetail?: boolean },
): Promise<void> {
  if (options?.openDetail) detailOpen.value = true;
  keyword.value = "";
  if (result.isGlobalTag) {
    globalTagsExpanded.value = true;
  } else {
    expandedLabels.value = { ...expandedLabels.value, [result.label]: true };
  }
  if (options?.preserveTab) {
    panelOpen.value = true;
    emit("panelOpenChange", true);
  } else {
    handleTabChange("results");
  }
  await nextTick();
  // Esc 或切换移动工具可能在等待渲染期间取消选择，不再把焦点交还旧对象。
  if (props.selectedResultId !== result.id) return;
  const resultButton = [
    ...(panelRoot.value?.querySelectorAll<HTMLElement>("[data-result-id]") ??
      []),
  ].find((element) => element.dataset.resultId === result.id);
  resultButton?.focus({ preventScroll: true });
  resultButton?.scrollIntoView?.({ block: "nearest" });
}
/** 关闭内容面板时同步清除详情，避免关闭后仍有悬空详情区。 */
function handlePanelClose(): void {
  panelOpen.value = false;
  emit("panelOpenChange", false);
  emit("select", "");
}
/** 仅隐藏对象属性及占位，保留画布、列表和时间轴的对象选择。 */
function handlePanelCloseDetail(): void {
  detailOpen.value = false;
}
/** 仅为当前选中对象切换属性，保留选择和功能页签。 */
function toggleObjectDetail(): void {
  if (!selectedResult.value) return;
  detailOpen.value = !detailOpen.value;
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
  detailOpen.value = !(detailOpen.value && props.selectedResultId === resultId);
  emit("select", resultId);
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
function handleCommentSelect(labelName: string): void {
  emit("commentSelect", labelName);
}
defineExpose({ focusResult, openComments, toggleObjectDetail });
</script>

<template>
  <aside
    ref="panelRoot"
    class="annotation-result-panel"
    :class="{
      'annotation-result-panel--closed': !panelOpen,
      'annotation-result-panel--light': light,
    }"
    aria-label="标注对象面板"
  >
    <div
      v-if="selectedResult && panelOpen && detailOpen && !externalDetails"
      ref="detailSlot"
      class="arp-detail-slot"
      :class="{ 'arp-detail-slot--dragging': detailDragging }"
      :style="detailStyle"
    >
      <AnnotationDetailPanel
        :light="props.light"
        :result="selectedResult"
        :label-options="labelOptions"
        :is-global-tag="selectedResult.isGlobalTag"
        :is-quality-mode="props.isQualityMode"
        :readonly="props.readonly"
        :show-quality-comment-action="props.isQualityMode"
        :quality-comment="props.qualityComment"
        :storage-busy="props.storageBusy"
        :required-object-name="props.showValidation"
        :show-attribute-sync="props.showAttributeSync"
        :attribute-sync-disabled="props.attributeSyncDisabled"
        @attribute-sync="emit('attributeSync')"
        @drag-start="startDetailDrag"
        @close="handlePanelCloseDetail"
        @quality-comment="handleQualityCommentOpen"
        @quality-comment-update="handleQualityCommentUpdate"
        @quality-comment-save="handleQualityCommentSave"
        @update="handleResultUpdate"
      >
        <template v-if="$slots.attributes" #attributes="slotProps">
          <slot name="attributes" v-bind="slotProps" />
        </template>
      </AnnotationDetailPanel>
    </div>
    <div v-if="panelOpen" class="arp-content">
      <header class="arp-header">
        <strong>{{ activeContentTitle }}</strong>
        <button
          v-if="isQualityMode && activeTab === 'comments'"
          class="arp-sample-comment"
          type="button"
          :title="t('imageAnnotationWorkbench.sampleComment')"
          :aria-label="t('imageAnnotationWorkbench.sampleComment')"
          :disabled="storageBusy"
          @click="emit('sampleComment')"
        >
          <CommentOutlined />
        </button>
        <button
          type="button"
          class="arp-close-button"
          :aria-label="closeLabel"
          title="关闭"
          @click="handlePanelClose"
        >
          <CloseCircleOutlined />
        </button>
      </header>
      <slot v-if="activeTab === 'results'" name="llm-details" />
      <div
        v-if="!$slots['llm-details'] || activeTab !== 'results'"
        class="arp-search-row"
      >
        <div class="arp-search">
          <SearchOutlined /><input
            v-model="searchKeyword"
            :aria-label="searchLabel"
            :placeholder="searchPlaceholder"
          />
        </div>
        <button
          v-if="activeTab !== 'validation'"
          type="button"
          class="arp-filter-button"
          aria-label="筛选"
          title="筛选（暂未开放）"
        >
          <FilterOutlined />
        </button>
      </div>
      <template v-if="activeTab === 'results' && !$slots['llm-details']">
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
                      'arp-result--selected': result.id === selectedResultId,
                    }"
                    @click="handleSelect(result.id)"
                  >
                    <span class="arp-result-index">{{ result.order }}</span
                    ><span class="arp-result-name"
                      >{{ result.label }}{{ result.order }}</span
                    ><span
                      class="arp-result-source"
                      :class="{
                        'arp-result-source--ai': result.isAiSuggestion,
                        'arp-result-source--manual': !result.isAiSuggestion,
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
          <a-empty v-else class="arp-empty" description="暂无匹配的标注对象" />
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
                <span class="arp-result-index">{{ tag.order }}</span>
                <span class="arp-result-name">{{ tag.labelName }}</span>
              </button>
            </div>
          </section>
        </div>
      </template>
      <AnnotationValidationList
        v-else-if="activeTab === 'validation'"
        :keyword="validationKeyword"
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
              <span v-if="card.isReviewing" class="arp-review-date font-sm">{{
                t("imageAnnotationWorkbench.reviewInProgress")
              }}</span>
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
                <span>{{ t("imageAnnotationWorkbench.reviewer") }}：</span>
                <span class="arp-review-name">{{
                  card.reviewer || t("imageAnnotationWorkbench.unknownReviewer")
                }}</span>
              </div>
            </header>
            <div v-if="!card.comments.length" class="arp-review-empty font-sm">
              暂无
            </div>
            <section
              v-for="comment in card.comments"
              :key="comment.id"
              class="arp-comment"
              :class="{
                'arp-comment--deleted': isCommentTargetDeleted(comment),
              }"
              @click="handleCommentSelect(comment.labelName)"
            >
              <div class="arp-comment-header flex-between">
                <strong class="arp-comment-label font-base">{{
                  comment.labelName
                }}</strong>
                <span
                  class="arp-comment-type font-xs"
                  :class="{
                    'arp-comment-type--must-fix': comment.type === 'must-fix',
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
                  :aria-label="`${t('imageAnnotationWorkbench.deleteComment')} ${comment.labelName}`"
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
    <nav class="arp-tabs" aria-label="标注面板页签" role="tablist">
      <button
        type="button"
        role="tab"
        aria-label="标注对象"
        title="标注对象"
        :aria-selected="activeTab === 'results'"
        :class="{ 'arp-tab--active': activeTab === 'results' }"
        @click="handleTabChange('results')"
      >
        <ScanOutlined />
      </button>
      <button
        type="button"
        role="tab"
        aria-label="审核批注"
        title="审核批注"
        :aria-selected="activeTab === 'comments'"
        :class="{ 'arp-tab--active': activeTab === 'comments' }"
        @click="handleTabChange('comments')"
      >
        <MessageOutlined />
      </button>
      <button
        v-if="showValidation"
        type="button"
        role="tab"
        :aria-label="t('imageAnnotationValidation.title')"
        :title="t('imageAnnotationValidation.title')"
        :aria-selected="activeTab === 'validation'"
        :class="{ 'arp-tab--active': activeTab === 'validation' }"
        @click="handleTabChange('validation')"
      >
        <span class="arp-validation-icon">
          <WarningOutlined />
          <sup
            v-if="validationCount"
            class="arp-validation-count font-xxs"
            :aria-label="
              t('imageAnnotationValidation.count', { count: validationCount })
            "
            >{{ validationCountDisplay }}</sup
          >
        </span>
      </button>
    </nav>
  </aside>
</template>

<style scoped lang="less">
// 列表仍各自滚动，隐藏轨道以免深色卡片出现系统白色滚动条。
.arp-groups-scroll,
.arp-comments-list,
.arp-global-items {
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
}
.annotation-result-panel {
  /* 独立变量覆盖新增内容，避免浅色皮肤只覆盖旧面板选择器而漏掉异常列表。 */
  --avl-background: var(--iaw-card-bg, #0b1220);
  --avl-border: var(--iaw-card-border, #20314a);
  --avl-text: var(--iaw-text, #dce6f5);
  --avl-text-secondary: var(--iaw-text-secondary, #b7c4d7);
  --avl-text-muted: var(--iaw-text-muted, #8798b1);
  box-sizing: border-box;
  position: absolute;
  z-index: 10;
  top: 0;
  right: 0;
  bottom: 0;
  display: flex;
  width: var(--iaw-result-panel-width, 358px);
  overflow: visible;
  border: 1px solid var(--iaw-card-border, #20314a);
  border-radius: var(--iaw-card-radius, 8px);
  background: var(--iaw-card-bg, #0b1220);
  color: var(--iaw-text, #dce6f5);
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
}
.annotation-result-panel--closed {
  width: var(--iaw-function-rail-width, 48px);
}
.annotation-result-panel--light {
  --avl-background: var(--iaw-light-card, #fff);
  --avl-border: var(--iaw-light-border, #e5e7eb);
  --avl-text: var(--iaw-light-text-primary, #111827);
  --avl-text-secondary: var(--iaw-light-text-secondary, #4b5563);
  --avl-text-muted: var(--iaw-light-text-muted, #6b7280);
}
/* 角标锚定图标右上角，不占用页签尺寸或改变图标间距。 */
.arp-validation-icon {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
}
.arp-validation-count {
  position: absolute;
  top: -5px;
  right: -7px;
  display: flex;
  min-width: 14px;
  height: 14px;
  align-items: center;
  justify-content: center;
  padding: 0 3px;
  border-radius: 8px;
  background: var(--dm-error, #ff4d4f);
  color: #fff;
  line-height: 14px;
  font-weight: 400;
  box-shadow: 0 0 0 1px var(--avl-background);
}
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
.arp-tabs {
  box-sizing: border-box;
  display: flex;
  width: var(--iaw-function-rail-width, 48px);
  flex: 0 0 var(--iaw-function-rail-width, 48px);
  flex-direction: column;
  align-items: center;
  gap: 0;
  padding-top: 0;
  border-left: 1px solid var(--iaw-card-border, #20314a);
  border-radius: 0 8px 8px 0;
  background: var(--iaw-card-bg, #0b1220);
}
.annotation-result-panel--closed .arp-tabs {
  width: 100%;
  flex: 1;
  border-left: 0;
  border-radius: var(--iaw-card-radius, 8px);
}
.arp-tabs button {
  box-sizing: border-box;
  display: grid;
  width: 100%;
  height: var(--iaw-panel-header-height, 48px);
  flex-shrink: 0;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: var(--iaw-text-muted, #8798b1);
  cursor: pointer;
  font-size: 19px;
}
.arp-tabs button:hover {
  color: var(--iaw-text-hover, #eef4ff);
}
.arp-tabs button.arp-tab--active {
  color: var(--dm-primary-hover);
}
.arp-content {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
  border-radius: 8px 0 0 8px;
  background: var(--iaw-card-bg, #0b1220);
}
.arp-header {
  box-sizing: border-box;
  display: flex;
  height: var(--iaw-panel-header-height, 48px);
  min-height: var(--iaw-panel-header-height, 48px);
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 12px;
  border-bottom: 1px solid var(--iaw-card-border, #20314a);
}
.arp-header strong {
  font-size: 16px;
}
.arp-header .arp-close-button {
  margin-left: auto;
}
.arp-sample-comment {
  align-self: center;
  line-height: 1;
}
.arp-close-button {
  display: grid;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  place-items: center;
  border: 0;
  background: transparent;
  color: var(--iaw-text-muted, #8798b1);
  cursor: pointer;
  font-size: 18px;
}
.arp-close-button:hover {
  color: var(--iaw-text-hover, #eef4ff);
}
.arp-search-row {
  box-sizing: border-box;
  display: flex;
  height: 48px;
  flex: 0 0 48px;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
}
.arp-search {
  box-sizing: border-box;
  display: flex;
  min-width: 0;
  height: 32px;
  flex: 1;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-section-bg, #0f1726);
  color: var(--iaw-text-muted, #8798b1);
}
.arp-search input {
  width: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--iaw-text, #dce6f5);
  font-size: 13px;
}
.arp-search input::placeholder {
  color: var(--iaw-text-muted, #8798b1);
}
.arp-filter-button {
  box-sizing: border-box;
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  place-items: center;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-section-bg, #0f1726);
  color: var(--iaw-text-muted, #8798b1);
  cursor: default;
  font-size: 17px;
}
.arp-list {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border-top: 1px solid var(--iaw-card-border, #20314a);
}
.arp-groups-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.arp-group {
  padding: 10px 12px 0;
}
.arp-group h3 {
  display: flex;
  align-items: center;
  margin: 0 0 8px;
  color: var(--iaw-text, #dce6f5);
  font-size: 13px;
  font-weight: 600;
}
.arp-group-eye,
.arp-group-toggle {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  margin-left: 4px;
  border: 0;
  background: transparent;
  color: var(--iaw-text-muted, #8798b1);
  cursor: pointer;
  font-size: 15px;
}
.arp-group-eye {
  margin-left: auto;
  border-radius: 4px;
}
.arp-group-toggle:hover {
  color: var(--iaw-text-hover, #eef4ff);
}
.arp-group em {
  color: var(--iaw-text-muted, #8798b1);
  font-style: normal;
  font-weight: normal;
}
.arp-group-dot {
  width: 7px;
  height: 7px;
  margin-right: 7px;
  border-radius: 50%;
  background: var(--dm-primary);
}
.arp-result-row {
  position: relative;
}
.arp-result-row .arp-result {
  // 操作统一相对对象行定位，文字为两个24px按钮及间隔预留空间。
  padding-right: 66px;
}
.arp-result-row:has(.arp-result-delete) .arp-result {
  padding-right: 94px;
}
.arp-result-edit {
  position: absolute;
  top: 6px;
  right: 34px;
}
.arp-result-row:has(.arp-result-delete) .arp-result-edit {
  right: 62px;
}
.arp-result {
  display: flex;
  width: 100%;
  height: 36px;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
  padding: 0 9px;
  border: 1px solid var(--iaw-item-border, #1d2f49);
  border-radius: 3px;
  background: var(--iaw-input-bg, #111c2d);
  color: var(--iaw-text-secondary, #b7c4d7);
  cursor: pointer;
  text-align: left;
}
.arp-result--selected {
  border-color: var(--dm-primary);
  background: color-mix(
    in srgb,
    var(--dm-primary) 20%,
    var(--iaw-card-bg, #0b1220)
  );
  color: #e6f4ff;
}
.arp-result-index {
  display: grid;
  width: 18px;
  height: 18px;
  place-items: center;
  border-radius: 50%;
  background: #293d58;
  font-size: 11px;
}
.arp-result-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.arp-result-source {
  display: inline-grid;
  flex: 0 0 2em;
  grid-template-columns: repeat(2, 1fr);
  place-items: center;
  width: 2em;
  font-size: 11px;
  font-weight: 600;
}
.arp-result-source--ai {
  color: var(--dm-primary-hover, #4096ff);
}
.arp-result-source--manual {
  color: var(--dm-success, #52c41a);
}
.arp-visible {
  position: absolute;
  top: 6px;
  right: 6px;
  display: inline-flex;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  color: var(--arp-action-color, var(--iaw-text-muted, #8798b1));
}
.arp-result-row:has(.arp-result-delete) .arp-visible {
  right: 34px;
}
.arp-result-delete {
  position: absolute;
  top: 6px;
  right: 6px;
}
.arp-result-edit,
.arp-result-delete,
.arp-comment-delete {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--arp-action-color, var(--iaw-text-muted, #8798b1));
  cursor: pointer;
}
.arp-empty {
  margin: auto 0;
}
.arp-empty :deep(.ant-empty-description) {
  color: var(--iaw-text-muted, #8798b1);
}
.arp-comments-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
  border-top: 1px solid var(--iaw-card-border, #20314a);
}
.arp-review-empty {
  padding: 14px 12px;
  color: var(--arp-review-muted, var(--iaw-text-muted, #8798b1));
  text-align: left;
}
.arp-review-card {
  overflow: hidden;
  border: 1px solid var(--arp-review-border, var(--iaw-control-border, #2a405d));
  border-radius: 6px;
  background: var(--arp-review-background, var(--iaw-card-bg, #0b1220));
}
.arp-review-card + .arp-review-card {
  margin-top: 12px;
}
.arp-review-header {
  padding: 12px;
  border-bottom: 1px solid
    var(--arp-review-border, var(--iaw-control-border, #2a405d));
  background: var(--arp-review-header-background, var(--iaw-input-bg, #111c2d));
}
.arp-review-date {
  display: block;
  color: var(--arp-review-text, var(--iaw-text, #dce6f5));
  font-variant-numeric: tabular-nums;
  line-height: 1.6;
}
.arp-review-reviewer {
  margin-top: 4px;
  color: var(--arp-review-muted, var(--iaw-text-secondary, #b7c4d7));
  line-height: 1.6;
}
.arp-review-name {
  overflow-wrap: anywhere;
}
.arp-comment {
  padding: 14px 12px;
  color: var(--iaw-text, #dce6f5);
  cursor: pointer;
}
.arp-comment:hover {
  background: rgb(127 150 175 / 8%);
}
.arp-comment--deleted,
.arp-comment--deleted:hover {
  --arp-comment-color: var(--arp-deleted-text, #64748b);
  background: var(--arp-deleted-background, #111827);
}
.arp-comment--deleted .arp-comment-header,
.arp-comment--deleted .arp-comment-label,
.arp-comment--deleted .arp-comment-reason,
.arp-comment--deleted .arp-comment-type {
  color: var(--arp-comment-color);
}
.arp-comment + .arp-comment {
  border-top: 1px solid
    var(--arp-review-border, var(--iaw-control-border, #2a405d));
}
.arp-comment-header {
  gap: 8px;
  color: #f0f5fb;
}
.arp-comment-label {
  min-width: 0;
  color: var(--iaw-text, #dce6f5);
  font-weight: 600;
  overflow-wrap: anywhere;
}
.arp-comment-body {
  position: relative;
  margin-top: 8px;
  // 始终预留操作区，按钮显隐不参与排版，保持卡片尺寸和文本换行一致。
  padding-right: 32px;
}
.arp-comment-reason {
  min-width: 0;
  color: var(--iaw-text-secondary, #b7c4d7);
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.arp-comment-delete {
  position: absolute;
  top: 0;
  right: 0;
}
.arp-visible:hover,
.arp-group-eye:hover:not(:disabled),
.arp-result-edit:hover:not(:disabled),
.arp-result-delete:hover:not(:disabled),
.arp-comment-delete:hover:not(:disabled) {
  background: rgb(127 150 175 / 12%);
}
.arp-result-edit:focus-visible,
.arp-result-delete:focus-visible,
.arp-comment-delete:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
.arp-result-edit:disabled,
.arp-result-delete:disabled,
.arp-comment-delete:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
.arp-comment-type {
  display: inline-flex;
  flex-shrink: 0;
  margin-left: auto;
  padding: 4px 10px;
  border: 1px solid currentColor;
  border-radius: 999px;
  line-height: 1.2;
}
.arp-comment-type--must-fix {
  color: #f06b6b;
}
.arp-comment-type--suggestion {
  color: #f2ad4b;
}
.arp-global-group {
  flex: 0 0 auto;
  padding: 10px 12px 12px;
  border-top: 1px solid var(--iaw-card-border, #20314a);
  background: var(--iaw-card-bg, #0b1220);
}
.arp-global-group--expanded {
  // 按内容向上展开，含标题和内边距的整体高度最多占列表可用空间的一半。
  box-sizing: border-box;
  display: flex;
  min-height: 0;
  max-height: 50%;
  flex: 0 1 auto;
  flex-direction: column;
}
.arp-global-header {
  display: flex;
  width: 100%;
  height: 30px;
  flex: 0 0 30px;
  align-items: center;
  gap: 7px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--iaw-text, #dce6f5);
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  text-align: left;
}
.arp-global-header:hover {
  color: #e6fffb;
}
.arp-global-title {
  flex: 1;
}
.arp-global-result {
  margin-top: 0;
  margin-bottom: 0;
}
.arp-global-items {
  flex: 0 1 auto;
  min-height: 0;
  padding: 6px 0 0;
  overflow-y: auto;
}
.arp-global-result + .arp-global-result {
  margin-top: 6px;
}
</style>
