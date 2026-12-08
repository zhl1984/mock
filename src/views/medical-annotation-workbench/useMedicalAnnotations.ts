import { computed, ref } from "vue";
import {
  readMedicalAnnotation,
  saveMedicalAnnotation,
} from "@/api/medical-annotation-mock";
import type {
  MedicalAnnotation,
  MedicalContext,
  MedicalMeasurementEntry,
  MedicalSnapshot,
} from "./types";
import utils from "@/utils";
import type { ImageAnnotationComment } from "@/views/image-annotation-workbench/types";

type EditingSnapshot = {
  annotations: MedicalAnnotation[];
  measurements: MedicalMeasurementEntry[];
  comments: ImageAnnotationComment[];
};

/** 标注与辅助测量独立存储，共用样本级历史及保存事务。 */
export function useMedicalAnnotations() {
  const annotations = ref<MedicalAnnotation[]>([]);
  const measurements = ref<MedicalMeasurementEntry[]>([]);
  const comments = ref<ImageAnnotationComment[]>([]);
  const selectedId = ref<string>();
  const selectedMeasurementId = ref<string>();
  const busy = ref(false);
  const submissionStatus = ref<MedicalSnapshot["status"]>("saved");
  const reviewDecision = ref<MedicalSnapshot["reviewDecision"]>();
  const loadFailed = ref(false);
  const history = ref<EditingSnapshot[]>([]);
  const future = ref<EditingSnapshot[]>([]);
  let identity: MedicalContext | undefined;
  const saved = ref("");
  const isSaved = computed(
    () =>
      JSON.stringify({
        annotations: annotations.value,
        measurements: measurements.value,
        comments: comments.value,
      }) === saved.value,
  );

  /** 嵌套控制点完整复制，调用方继续操作不能污染撤回或保存快照。 */
  function snapshot(): EditingSnapshot {
    return utils.cloneDeep({
      annotations: annotations.value,
      measurements: measurements.value,
      comments: comments.value,
    });
  }
  /** 成功读取后再替换当前样本；失败保留旧编辑和保存身份。 */
  async function load(context: MedicalContext): Promise<void> {
    busy.value = true;
    try {
      const data = await readMedicalAnnotation(context);
      identity = context;
      annotations.value = data.annotations;
      measurements.value = data.measurements ?? [];
      comments.value = data.comments ?? [];
      submissionStatus.value = data.status;
      reviewDecision.value = data.reviewDecision;
      saved.value = JSON.stringify(snapshot());
      history.value = [];
      future.value = [];
      selectedId.value = undefined;
      selectedMeasurementId.value = undefined;
      loadFailed.value = false;
    } catch (error) {
      // 首次读取坏记录禁止保存；切换失败仍可保存原样本。
      loadFailed.value = !identity;
      throw error;
    } finally {
      busy.value = false;
    }
  }
  /** 编辑前记录统一快照，辅助测量与矩形操作可按实际发生顺序撤回。 */
  function record(allowSubmitted = false): boolean {
    if (busy.value || loadFailed.value || !identity || (!allowSubmitted && submissionStatus.value === "submitted")) return false;
    history.value = [...history.value.slice(-49), snapshot()];
    future.value = [];
    return true;
  }
  /** 对象编辑只接收标注数据，并保留样本的固定全局属性入口。 */
  function change(
    next: MedicalAnnotation[],
    nextMeasurements = measurements.value,
  ): void {
    if (!record()) return;
    const globals = annotations.value.filter(
      (item) =>
        item.isGlobalTag && !next.some((result) => result.id === item.id),
    );
    annotations.value = utils.cloneDeep([
      ...next.filter((item) => !item.measurement),
      ...globals,
    ]);
    // 对象及其测量属于同一次编辑，撤回时一起恢复。
    const objectIds = new Set(annotations.value.map((item) => item.id));
    replaceMeasurements(
      nextMeasurements.filter(
        (item) => !item.annotationId || objectIds.has(item.annotationId),
      ),
    );
  }
  /** 替换测量集合并清除已经失效的绘图选择。 */
  function replaceMeasurements(next: MedicalMeasurementEntry[]): void {
    measurements.value = utils.cloneDeep(next);
    if (!next.some((item) => item.id === selectedMeasurementId.value))
      selectedMeasurementId.value = undefined;
  }
  /** 测量集合无标签和对象编号，修改不触碰任何标注对象。 */
  function changeMeasurements(next: MedicalMeasurementEntry[]): void {
    if (!record()) return;
    replaceMeasurements(next);
  }
  /** 批注与样本统一保存，失败保留编辑；切层不改变其关联。 */
  function changeComments(next: ImageAnnotationComment[]): void {
    if (reviewDecision.value || !record(true)) return;
    comments.value = utils.cloneDeep(next);
  }
  /** 对象属性与几何更新仍保留其所属层。 */
  function update(id: string, patch: Partial<MedicalAnnotation>): void {
    change(
      annotations.value.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    );
  }
  /** 统一恢复两类集合并清除失效选择，不创建或打开对象属性。 */
  function restore(data: EditingSnapshot): void {
    annotations.value = data.annotations;
    measurements.value = data.measurements;
    comments.value = data.comments;
    if (!annotations.value.some((item) => item.id === selectedId.value))
      selectedId.value = undefined;
    if (
      !measurements.value.some(
        (item) => item.id === selectedMeasurementId.value,
      )
    )
      selectedMeasurementId.value = undefined;
  }
  /** 撤回覆盖当前样本全部层，辅助图形也保留原层号。 */
  function undo(): void {
    if (busy.value || submissionStatus.value === "submitted" || !history.value.length) return;
    future.value.push(snapshot());
    restore(history.value.pop()!);
  }
  /** 恢复沿用同一保存基线；新编辑会清除可恢复记录。 */
  function redo(): void {
    if (busy.value || submissionStatus.value === "submitted" || !future.value.length) return;
    history.value.push(snapshot());
    restore(future.value.pop()!);
  }
  /** 两类数据在同一Mock记录内原子保存，失败不更新基线。 */
  async function save(
    status: MedicalSnapshot["status"] = submissionStatus.value,
    decision: MedicalSnapshot["reviewDecision"] | null = reviewDecision.value,
  ): Promise<void> {
    if (!identity || busy.value || loadFailed.value)
      throw new Error("Medical sample not ready");
    busy.value = true;
    const data = snapshot();
    // 没有测量时保留旧文件结构，已有矩形样例无需改写字段。
    const payload = {
      annotations: data.annotations,
      ...(data.measurements.length ? { measurements: data.measurements } : {}),
      ...(data.comments.length ? { comments: data.comments } : {}),
      status,
      ...(decision ? { reviewDecision: decision } : {}),
    };
    try {
      await saveMedicalAnnotation(identity, payload);
      submissionStatus.value = status;
      reviewDecision.value = decision ?? undefined;
      saved.value = JSON.stringify(data);
    } finally {
      busy.value = false;
    }
  }
  return {
    annotations,
    measurements,
    comments,
    changeComments,
    selectedId,
    selectedMeasurementId,
    history,
    future,
    busy,
    loadFailed,
    isSaved,
    submissionStatus,
    reviewDecision,
    load,
    change,
    changeMeasurements,
    update,
    undo,
    redo,
    save,
  };
}
