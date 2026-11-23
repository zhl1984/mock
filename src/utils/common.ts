import { getAnnotationTaskOhifStudyInstanceUidApi } from "@/api/annotation-task";
import { getTaskDetailApi } from "@/api/task";
import {
  SCENARIO_URL_MAPPING,
  ScenarioDesignerCode,
  type SCENARIO_TYPE,
} from "@/constants/scenario";
import { i18n } from "@/locales";
import { message } from "ant-design-vue";
import { generateId } from "@/utils/id";

// 对应用暴露统一入口；独立 SDK 可直接引用无业务依赖的纯实现。
export { generateId } from "@/utils/id";

/** 将数组转换为 Map；未指定字段时分别使用索引和整行数据。 */
export function toMap<T>(list: readonly T[]): Map<number, T>;
export function toMap<T, K extends keyof T>(
  list: readonly T[],
  key: K,
): Map<T[K], T>;
export function toMap<T, K extends keyof T, V extends keyof T>(
  list: readonly T[],
  key: K,
  value: V,
): Map<T[K], T[V]>;
export function toMap<T, K extends keyof T, V extends keyof T>(
  list: readonly T[],
  key?: K,
  value?: V,
): Map<number | T[K], T | T[V]> {
  return new Map(
    list.map((item, index) => [
      key === undefined ? index : item[key],
      value === undefined ? item : item[value],
    ]),
  );
}

export type CommonUtils = {
  generateId: typeof generateId;
  toMap: typeof toMap;
  getPublicImageUrl: typeof getPublicImageUrl;
  goToScenarioWorkbench: typeof goToScenarioWorkbench;
};

/** 工作台任务类型：与任务详情业务模型一致，审核任务为 review。 */
export type ScenarioWorkbenchTaskType = "annotation" | "review";

/** 工作台模式覆盖待开始、进行中与已完成，与任务详情状态取值一致。 */
export type ScenarioWorkbenchStatus = "pending" | "inProgress" | "completed";

/** 工作台样本状态，与任务详情样本业务枚举一致。 */
export type ScenarioWorkbenchSampleStatus =
  | "unsubmitted"
  | "submitted"
  | "reworking"
  | "unreviewed"
  | "reworkReview"
  | "reviewed";

/** 工作台跳转所需的业务上下文参数。 */
export interface ScenarioWorkbenchParams {
  taskId: string | number;
  /** 未传时查询任务的无筛选首个样本。 */
  itemId?: string | number;
  /** 任务类型；审核任务传 review，标注任务传 annotation。 */
  taskType: ScenarioWorkbenchTaskType;
  /** 未传或无对应模式时不写入 mode。 */
  status?: ScenarioWorkbenchStatus;
  /** 当前样本状态；待返修时 mode 固定为 re。 */
  sampleStatus?: ScenarioWorkbenchSampleStatus;
}

/** 生成兼容 Vite base 配置的 public/images 静态资源地址。 */
export function getPublicImageUrl(path: string): string {
  const imageUrl = `${import.meta.env.BASE_URL}images/${path.replace(/^\/+/, "")}`;
  return `${imageUrl}?v=${encodeURIComponent(import.meta.env.VITE_PUBLIC_VERSION)}`;
}

/** HTTP 层已弹窗的错误不再重复提示，避免遮挡工作台跳转失败原因。 */
function isHandledHttpError(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && "status" in error && error.status,
  );
}

/**
 * 解析工作台 mode。
 * 待返修样本固定为 re，覆盖任务级只读或质检模式。
 * 其余：审核进行中为 qc；标注进行中不传 mode；待开始与已完成均为只读。
 */
function resolveWorkbenchMode(
  taskType: ScenarioWorkbenchTaskType,
  status?: ScenarioWorkbenchStatus,
  sampleStatus?: ScenarioWorkbenchSampleStatus,
): string | undefined {
  // 样本待返修时进入返修模式，直接用业务状态判断，不再沿用任务状态对应的 qc 或 readonly。
  if (sampleStatus === "reworking") return "re";
  const modeByStatus: Record<ScenarioWorkbenchStatus, string> =
    taskType === "review"
      ? { pending: "readonly", inProgress: "qc", completed: "readonly" }
      : { pending: "readonly", inProgress: "", completed: "readonly" };
  const mode = status ? modeByStatus[status] : undefined;
  return mode || undefined;
}

/**
 * 按场景生成工作台地址并打开新窗口；缺少样本时先定位任务的无筛选首个样本。
 * 2D 场景使用配置入口；CT 场景需先查询 studyInstanceUID。
 */
export async function goToScenarioWorkbench(
  designerCode: SCENARIO_TYPE,
  params: ScenarioWorkbenchParams,
): Promise<void> {
  const workbenchUrl = SCENARIO_URL_MAPPING[designerCode];
  if (!workbenchUrl) {
    message.warning(i18n.global.t("annotationTask.feedback.workbenchFailed"));
    return;
  }

  try {
    const taskId = String(params.taskId);
    let { itemId, sampleStatus } = params;
    // 调用方指定样本时直接定位；空列表仅查询一条无筛选样本。
    if (itemId == null || itemId === "") {
      const task = await getTaskDetailApi(taskId, { pageNo: 1, pageSize: 1 });
      const sample = task.samples[0];
      if (!sample) {
        message.warning(
          i18n.global.t("annotationTask.feedback.workbenchFailed"),
        );
        return;
      }
      itemId = sample.itemId;
      sampleStatus = sample.status;
    }

    // 按工作台协议写入样本 ID，样本状态只参与模式选择。
    const url = new URL(workbenchUrl, window.location.origin);
    url.searchParams.set("taskId", taskId);
    url.searchParams.set("taskType", params.taskType);
    const mode = resolveWorkbenchMode(
      params.taskType,
      params.status,
      sampleStatus,
    );
    if (mode) url.searchParams.set("mode", mode);
    url.searchParams.set(
      designerCode === ScenarioDesignerCode.PointCloud3D ? "clipId" : "itemId",
      String(itemId),
    );

    // 仅 CT 工作台需要用样本 ID 查询影像标识。
    if (designerCode === ScenarioDesignerCode.Medical) {
      const studyInstanceUID = await getAnnotationTaskOhifStudyInstanceUidApi(
        String(itemId),
      );
      url.searchParams.set("StudyInstanceUIDs", studyInstanceUID);
    }
    window.open(url.toString(), "_blank", "noopener,noreferrer");
  } catch (error: unknown) {
    if (isHandledHttpError(error)) return;
    const errorMessage =
      error instanceof Error && error.message
        ? error.message
        : i18n.global.t("annotationTask.feedback.workbenchFailed");
    message.warning(errorMessage);
  }
}

export const commonUtils: CommonUtils = {
  generateId,
  getPublicImageUrl,
  toMap,
  goToScenarioWorkbench,
};
