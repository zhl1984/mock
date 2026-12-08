import { computed, ref, watch, type Ref } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import type AnnotationResultPanel from "@/views/image-annotation-workbench/components/AnnotationResultPanel.vue";
import type {
  ImageAnnotationComment,
  ImageAnnotationResult,
  ImageAnnotationReview,
} from "@/views/image-annotation-workbench/types";
import type { useMedicalAnnotations } from "./useMedicalAnnotations";

/** 医疗审核使用本样本快照和共用卡片；不伪造真实后台审核结果。 */
export function useMedicalReview(
  state: ReturnType<typeof useMedicalAnnotations>,
  busy: () => boolean,
  sampleId: () => string | undefined,
  panel: Ref<InstanceType<typeof AnnotationResultPanel> | undefined>,
  selectObject: (id: string) => void,
  centerComment: (result?: ImageAnnotationResult) => void,
) {
  const { t } = useI18n();
  const qualityMode = ref(false);
  const reviewer = computed(() => t("medicalWorkbench.review.reviewer"));
  const currentReview = ref<ImageAnnotationReview>();
  const reviewEditable = computed(() => qualityMode.value && !state.reviewDecision.value);
  const activeReviewId = computed(() => reviewEditable.value ? currentReview.value?.id : undefined);
  const qualityDraft = ref<{ reason: string; type: "must-fix" | "suggestion" }>(
    { reason: "", type: "must-fix" },
  );
  const sampleCommentOpen = ref(false);
  const sampleContent = ref("");
  const sampleType = ref<"must-fix" | "suggestion">("must-fix");
  const rejectOpen = ref(false);
  /** 新一轮只建立会话身份；首次批注保存时才写入Mock。 */
  function beginReview(): void {
    currentReview.value = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      reviewer: reviewer.value,
    };
  }
  /** 切模式只影响界面，已有审核批注保留为历史，不改变几何。 */
  function setMode(enabled: boolean): void {
    if (busy()) return;
    qualityMode.value = enabled;
    if (enabled && !currentReview.value && reviewEditable.value) beginReview();
    if (enabled) panel.value?.openComments();
  }
  const targetName = computed(
    () =>
      state.annotations.value.find((item) => item.id === state.selectedId.value)
        ?.labelName,
  );
  /** 切换对象回显本轮已保存意见，草稿不串到其他对象。 */
  function loadDraft(): void {
    const comment = state.comments.value.find(
      (item) =>
        item.review?.id === activeReviewId.value &&
        item.labelName === targetName.value,
    );
    qualityDraft.value = {
      reason: comment?.reason ?? "",
      type: comment?.type ?? "must-fix",
    };
  }
  watch([targetName, activeReviewId, state.comments], loadDraft);
  watch(sampleId, () => {
    currentReview.value = undefined;
    sampleCommentOpen.value = false;
    rejectOpen.value = false;
    if (reviewEditable.value) beginReview();
  });
  /** 属性内批注表单保持受控，关闭属性不清除选中对象。 */
  function updateDraft(patch: Partial<typeof qualityDraft.value>): void {
    qualityDraft.value = { ...qualityDraft.value, ...patch };
  }
  /** 同一审核同一目标只保留一条意见；保存失败保留待重试数据。 */
  async function saveComment(
    labelName: string,
    reason: string,
    type: ImageAnnotationComment["type"],
  ): Promise<boolean> {
    if (!reviewEditable.value || busy() || !reason.trim()) return false;
    if (!currentReview.value) beginReview();
    const previous = state.comments.value.find(
      (item) =>
        item.review?.id === activeReviewId.value &&
        item.labelName === labelName,
    );
    const item: ImageAnnotationComment = {
      id: previous?.id ?? crypto.randomUUID(),
      order: previous?.order ?? state.comments.value.length + 1,
      labelName,
      reason: reason.trim(),
      type,
      review: currentReview.value,
    };
    state.changeComments([
      ...state.comments.value.filter((comment) => comment.id !== item.id),
      item,
    ]);
    try {
      await state.save();
      panel.value?.openComments();
      return true;
    } catch {
      message.error(t("medicalWorkbench.saveFailed"));
      return false;
    }
  }
  /** 对象批注按名称关联，与2D卡片的删除置灰和点击定位规则一致。 */
  async function saveObjectComment(): Promise<void> {
    if (targetName.value)
      await saveComment(
        targetName.value,
        qualityDraft.value.reason,
        qualityDraft.value.type,
      );
  }
  /** 再次打开回显本轮样本意见，历史审核始终只读。 */
  function openSampleComment(): void {
    if (!reviewEditable.value || busy()) return;
    const saved = state.comments.value.find(
      (item) =>
        item.review?.id === activeReviewId.value &&
        item.labelName === t("imageAnnotationWorkbench.sampleName"),
    );
    sampleContent.value = saved?.reason ?? "";
    sampleType.value = saved?.type ?? "must-fix";
    sampleCommentOpen.value = true;
  }
  /** 样本意见没有对象几何，不受切层或对象删除影响。 */
  async function saveSampleComment(): Promise<void> {
    if (
      await saveComment(
        t("imageAnnotationWorkbench.sampleName"),
        sampleContent.value,
        sampleType.value,
      )
    ) {
      sampleCommentOpen.value = false;
      sampleContent.value = "";
    }
  }
  /** 仅允许删除当前审核内批注；历史卡片始终只读。 */
  async function deleteComment(id: string): Promise<void> {
    if (
      !reviewEditable.value ||
      busy() ||
      !state.comments.value.some(
        (item) => item.id === id && item.review?.id === activeReviewId.value,
      )
    )
      return;
    state.changeComments(state.comments.value.filter((item) => item.id !== id));
    try {
      await state.save();
    } catch {
      message.error(t("medicalWorkbench.saveFailed"));
    }
  }
  /** 审核卡片定位对象所属层；已删除目标不再触发选择。 */
  function selectComment(name: string): void {
    if (busy()) return;
    if (name === t("imageAnnotationWorkbench.sampleName")) {
      centerComment();
      return;
    }
    const item = state.annotations.value.find(
      (entry) => entry.labelName === name,
    );
    if (item) {
      selectObject(item.id);
      void panel.value?.focusResult(item, { openDetail: true });
      if (!item.isGlobalTag) centerComment(item);
    }
  }
  /** 驳回只需确认，完成后当前审核成为历史；失败保留所有意见。 */
  async function finishReview(decision: "pass" | "reject"): Promise<boolean> {
    if (busy() || !reviewEditable.value) return false;
    try {
      await state.save(undefined, decision);
      rejectOpen.value = false;
      currentReview.value = undefined;
      return true;
    } catch {
      message.error(t("medicalWorkbench.saveFailed"));
      return false;
    }
  }
  return {
    qualityMode,
    reviewEditable,
    qualityDraft,
    activeReviewId,
    reviewer,
    sampleCommentOpen,
    sampleContent,
    sampleType,
    rejectOpen,
    setMode,
    updateDraft,
    saveObjectComment,
    saveSampleComment,
    openSampleComment,
    deleteComment,
    selectComment,
    pass: () => finishReview("pass"),
    reject: () => finishReview("reject"),
  };
}
