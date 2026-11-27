import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { getProjectTaskMockRows } from "@/views/task-management/project-task-mock";
import { createMedicalTaskDetail } from "@/api/medical-project-task";
import { MEDICAL_PROJECT_CODE } from "@/api/project-design-seed";
import { i18n } from "@/locales";
import { validMeasurement } from "@/views/medical-annotation-workbench/measurementGeometry";
import {
  medicalImagingSigns,
  medicalLobes,
  type MedicalAnnotation,
  type MedicalContext,
  type MedicalMeasurementEntry,
  type MedicalSnapshot,
} from "@/views/medical-annotation-workbench/types";

export const MEDICAL_SLICE_COUNT = 113;

/** 全局标签使用独立ID及零层号，不参与CT几何、矩形编号或患者诊断。 */
export function createMedicalGlobalTags(): MedicalAnnotation[] {
  return ["imageInfo", "annotationNotes"].map((key, index) => ({
    id: `medical-global-${key}`,
    label: i18n.global.t(`medicalWorkbench.${key}`),
    labelName: i18n.global.t(`medicalWorkbench.${key}`),
    order: index + 1,
    slice: 0,
    isGlobalTag: true,
    visible: true,
    isAiSuggestion: false,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    customText1: "",
  }));
}

/** 同源LIDC参考序列仅供原型预览；每层单独请求，加载成功后才标记轨道。 */
export function getMedicalSliceUrl(slice: number): string {
  return `${import.meta.env.BASE_URL}images/medical/chest-ct/${String(slice).padStart(3, "0")}.jpg`;
}

/** 按真实原型任务记录取样本列表，拒绝跨项目、未知和审核任务。 */
export async function getMedicalSamples(projectId: string, taskId: string) {
  if (projectId !== MEDICAL_PROJECT_CODE)
    throw new Error("Invalid medical project");
  const rows = await getProjectTaskMockRows(projectId);
  const task = rows.find(
    (row) => row.id === taskId && row.type === "annotation",
  );
  if (!task) throw new Error("Unknown medical annotation task");
  return createMedicalTaskDetail(task).samples;
}

/** 身份以JSON元组编码，避免项目、任务或样本分隔符造成存储键碰撞。 */
function storageKey(context: MedicalContext): string {
  return `medical-annotation:${JSON.stringify([context.projectId, context.taskId, context.itemId])}`;
}

/** 严格检查层数及几何数据，损坏快照报错，不能以空对象覆盖。 */
export function isMedicalSnapshot(value: unknown): value is MedicalSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<MedicalSnapshot>;
  return (
    (snapshot.status === "saved" || snapshot.status === "submitted") &&
    (snapshot.comments === undefined ||
      (Array.isArray(snapshot.comments) &&
        snapshot.comments.every(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.order === "number" &&
            typeof item.labelName === "string" &&
            typeof item.reason === "string" &&
            (item.type === "must-fix" || item.type === "suggestion") &&
            (item.review === undefined ||
              (typeof item.review.id === "string" &&
                typeof item.review.createdAt === "string" &&
                typeof item.review.reviewer === "string")),
        ))) &&
    Array.isArray(snapshot.annotations) &&
    snapshot.annotations.every(
      (item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.label === "string" &&
        typeof item.labelName === "string" &&
        (item.customText1 === undefined ||
          typeof item.customText1 === "string") &&
        (item.meanCtValue == null || Number.isFinite(item.meanCtValue)) &&
        (item.lungLobe == null || medicalLobes.includes(item.lungLobe)) &&
        (item.imagingSigns === undefined ||
          (Array.isArray(item.imagingSigns) &&
            item.imagingSigns.every((sign) =>
              medicalImagingSigns.includes(sign),
            ))) &&
        (item.isGlobalTag === undefined ||
          typeof item.isGlobalTag === "boolean") &&
        Number.isFinite(item.order) &&
        typeof item.visible === "boolean" &&
        typeof item.isAiSuggestion === "boolean" &&
        (item.measurement === undefined ||
          validMeasurement(item.measurement)) &&
        // 全局属性没有影像几何；普通对象必须具备有效层数和矩形范围。
        (item.isGlobalTag === true
          ? item.id.startsWith("medical-global-") && item.slice === 0
          : Number.isInteger(item.slice) &&
            item.slice >= 1 &&
            item.slice <= MEDICAL_SLICE_COUNT &&
            [item.x, item.y, item.width, item.height].every(Number.isFinite) &&
            item.x >= 0 &&
            item.y >= 0 &&
            (item.measurement
              ? validMeasurement(item.measurement) &&
                item.width >= 0 &&
                item.height >= 0
              : item.width > 0 && item.height > 0) &&
            item.x + item.width <= 100.01 &&
            item.y + item.height <= 100.01),
    ) &&
    new Set(snapshot.annotations.map((item) => item.id)).size ===
      snapshot.annotations.length &&
    // 辅助图形单独校验，不需要标签和矩形包围框，也不能重复ID。
    (snapshot.measurements === undefined ||
      (Array.isArray(snapshot.measurements) &&
        snapshot.measurements.every(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.visible === "boolean" &&
            (item.annotationId === undefined ||
              (typeof item.annotationId === "string" &&
                snapshot.annotations!.some(
                  (owner) =>
                    owner.id === item.annotationId &&
                    !owner.isGlobalTag &&
                    !owner.measurement,
                ))) &&
            Number.isInteger(item.slice) &&
            item.slice >= 1 &&
            item.slice <= MEDICAL_SLICE_COUNT &&
            validMeasurement(item.measurement),
        ) &&
        new Set([
          ...snapshot.annotations.map((item) => item.id),
          ...snapshot.measurements.map((item) => item.id),
        ]).size ===
          snapshot.annotations.length + snapshot.measurements.length))
  );
}

/** 读取独立医疗样本；首次只提供空备注的全局入口，不伪造患者标注。 */
export async function readMedicalAnnotation(
  context: MedicalContext,
): Promise<MedicalSnapshot> {
  const snapshot = (await readMockStorage(
    storageKey(context),
    isMedicalSnapshot,
  )) ?? {
    annotations: [],
    status: "saved",
  };
  // 将历史试用版测量迁移出标注对象，避免刷新后重新出现在右侧列表。
  const measurements: MedicalMeasurementEntry[] = [
    ...(snapshot.measurements ?? []),
    ...snapshot.annotations
      .filter((item) => item.measurement && !item.isGlobalTag)
      .map((item) => ({
        id: item.id,
        slice: item.slice,
        visible: item.visible,
        measurement: item.measurement!,
      })),
  ];
  const annotations = snapshot.annotations.filter((item) => !item.measurement);
  // 只补齐旧快照缺失的全局入口，保留原矩形和已填写备注。
  const missing = createMedicalGlobalTags().filter(
    (tag) => !annotations.some((item) => item.id === tag.id),
  );
  return {
    ...snapshot,
    annotations: [...annotations, ...missing],
    measurements,
  };
}

/** 本地等待文件落盘，部署仅会话模拟；不调用真实医疗保存或任务提交接口。 */
export async function saveMedicalAnnotation(
  context: MedicalContext,
  snapshot: MedicalSnapshot,
): Promise<void> {
  if (
    !isMedicalSnapshot(snapshot) ||
    snapshot.annotations.some((item) => item.measurement)
  )
    throw new Error("Invalid medical annotations");
  await writeMockStorage(storageKey(context), snapshot);
}
