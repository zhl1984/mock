import { computed, ref, shallowRef } from "vue";
import { i18n } from "@/locales";
import {
  getLlmProject,
  getLlmWorkbenchContext,
  saveLlmSampleResult,
  reviewLlmSample,
  decideLlmTask,
  previewLlmResult,
  replaceMappedOutput,
  requiredReviewSamples,
  runLlmPendingTasks,
} from "@/api/llm-image-project";
import type {
  JsonValue,
  LlmWorkbenchContext,
} from "@/api/llm-image-project/types";
import type { ImageAnnotationResult } from "./types";
import { fromCanvasResults, toCanvasResults } from "./llmGeometry";

/**
 * 将真实LLM任务接入现有工作台；所有业务读写继续由API持有。
 * 本地current仅是当前可提交草稿，不修改原始模型快照。
 * 角色、当前审核层级和编辑权限以任务API返回为准。
 */
export function useLlmWorkbench() {
  const context = shallowRef<LlmWorkbenchContext>();
  const current = shallowRef<JsonValue>(null);
  const canvasVersion = ref(0);
  let projectCode = "";
  let taskId = "";
  const active = computed(() => Boolean(context.value));
  // 地址名称不作为角色依据，防止审核URL被错误复位或越权切换。
  const isReview = computed(() => context.value?.reviewLevel !== undefined);
  const canEdit = computed(() =>
    Boolean(context.value?.canEdit && context.value.sample.result),
  );
  // 导航保留全部任务成员，应审范围另行标识，不能把抽检误做删样本。
  const samples = computed(() => context.value?.task.samples ?? []);
  const requiredSamples = computed(() =>
    context.value
      ? requiredReviewSamples(context.value.project, context.value.task)
      : [],
  );
  const sampleRequired = computed(() =>
    Boolean(
      context.value && requiredSamples.value.includes(context.value.sample.id),
    ),
  );
  // 仅审核仍能对当前层级的已生成样本给出结论。
  const canReviewSample = computed(() => {
    const state = context.value;
    return Boolean(
      state?.reviewLevel !== undefined &&
        state.task.status === "review" &&
        state.reviewLevel === state.task.reviewLevel &&
        state.sample.status === "generated" &&
        state.sample.result &&
        sampleRequired.value,
    );
  });
  const mapped = computed(() => {
    const value = context.value;
    // 失败及等待样本保持真实空结果，不合成可提交的预测。
    if (!value?.sample.result) return { objects: [], tags: {}, caption: "" };
    return previewLlmResult(
      current.value,
      value.project.config.mapping,
      value.sample.imageWidth,
      value.sample.imageHeight,
      value.project.config.templateMappings,
    );
  });
  const canvasResults = computed(() => {
    const sample = context.value?.sample;
    return sample
      ? toCanvasResults(
          mapped.value.objects,
          sample.imageWidth,
          sample.imageHeight,
        )
      : [];
  });

  /** 装载结果后更新画布版本，保存后的对象ID重新跟随JSON数组顺序。 */
  function applyContext(next: LlmWorkbenchContext): void {
    context.value = next;
    current.value = structuredClone(next.sample.result?.current ?? null);
    canvasVersion.value++;
  }

  /** 仅识别已创建LLM项目；不存在的LLM任务不回退演示样本。 */
  async function initialize(query: Record<string, unknown>): Promise<boolean> {
    // 缺项目参数属于传统独立设计器，识别不到项目时保持原行为。
    projectCode = typeof query.projectId === "string" ? query.projectId : "";
    if (!projectCode || !(await getLlmProject(projectCode))) return false;
    taskId = typeof query.taskId === "string" ? query.taskId : "";
    if (!taskId)
      throw new Error(i18n.global.t("llmImageWorkbench.missingTask"));
    applyContext(
      await getLlmWorkbenchContext(
        projectCode,
        taskId,
        typeof query.itemId === "string" ? query.itemId : undefined,
      ),
    );
    return true;
  }

  /** 只从本任务样本切换上下文，不制造不存在的帧或导航成员。 */
  async function loadSample(sampleId: string): Promise<void> {
    applyContext(await getLlmWorkbenchContext(projectCode, taskId, sampleId));
  }

  /** 合法JSON及映射全部通过后才替换草稿，非法输入由编辑器继续保留。 */
  function setCurrent(value: JsonValue): void {
    const state = context.value;
    // 已完成层级和非返修标注任务不接受JSON编辑事件。
    if (!state || !canEdit.value) return;
    previewLlmResult(
      value,
      state.project.config.mapping,
      state.sample.imageWidth,
      state.sample.imageHeight,
      state.project.config.templateMappings,
    );
    current.value = structuredClone(value);
    canvasVersion.value++;
  }

  /** 将当前画布写入当前JSON根；未映射字段和隐藏目标完整保留。 */
  function withCanvas(results: ImageAnnotationResult[]): JsonValue {
    const state = context.value;
    if (!state) return current.value;
    return replaceMappedOutput(
      current.value,
      state.project.config.mapping,
      fromCanvasResults(
        results,
        mapped.value.objects,
        state.sample.imageWidth,
        state.sample.imageHeight,
      ),
      mapped.value.tags,
      mapped.value.caption,
      state.sample.imageWidth,
      state.sample.imageHeight,
    );
  }

  /** 先完成mock-storage写入，再加载已保存快照；写入失败不丢失草稿。 */
  async function save(results: ImageAnnotationResult[]): Promise<void> {
    const state = context.value;
    if (!state || !canEdit.value) return;
    const next = withCanvas(results);
    // 无变化的保存不能生成假修订，也不能清除刚记录的样本审核结论。
    if (JSON.stringify(next) === JSON.stringify(state.sample.result?.current))
      return;
    // 用装载时的版本参与CAS，另一标签的修订不能被当前旧草稿静默覆盖。
    await saveLlmSampleResult(
      projectCode,
      taskId,
      state.sample.id,
      next,
      state.project.revision,
    );
    // 成功后重新读取规范化ID与版本，后续保存继续基于同一实际结果。
    await loadSample(state.sample.id);
  }

  /** 样本审核与任务提交分开；驳回必须由审核人填写明确原因。 */
  async function review(
    decision: "pass" | "reject",
    reason?: string,
  ): Promise<void> {
    const state = context.value;
    if (decision === "reject" && !reason?.trim())
      throw new Error(i18n.global.t("llmImageWorkbench.reasonRequired"));
    if (!state || !isReview.value) return;
    await reviewLlmSample(
      projectCode,
      taskId,
      state.sample.id,
      decision,
      reason?.trim(),
      state.project.revision,
    );
    await loadSample(state.sample.id);
  }

  /** 审核范围及试标全量要求交由业务API验证，当前样本通过不等于任务通过。 */
  async function submitTask(
    decision: "pass" | "reject",
    reason?: string,
  ): Promise<void> {
    if (decision === "reject" && !reason?.trim())
      throw new Error(i18n.global.t("llmImageWorkbench.reasonRequired"));
    const state = context.value;
    if (!state) return;
    // 返修标注重新提交一级质检；审核入口才有权给出质检结论。
    if (!isReview.value && decision === "pass")
      await runLlmPendingTasks(projectCode, taskId);
    else
      await decideLlmTask(
        projectCode,
        taskId,
        decision,
        reason?.trim(),
        state.project.revision,
      );
    await loadSample(state.sample.id);
  }

  return {
    context,
    current,
    active,
    isReview,
    canEdit,
    samples,
    mapped,
    canvasResults,
    canvasVersion,
    requiredSamples,
    sampleRequired,
    canReviewSample,
    initialize,
    loadSample,
    setCurrent,
    withCanvas,
    save,
    review,
    submitTask,
  };
}
