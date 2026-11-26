import { getAnnotationTaskOhifStudyInstanceUidApi } from "@/api/annotation-task";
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
  itemId: string | number;
  /** 任务类型；审核任务传 review，标注任务传 annotation。 */
  taskType?: ScenarioWorkbenchTaskType;
  status?: ScenarioWorkbenchStatus;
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
 * 按场景生成工作台地址并打开新窗口。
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

  /** 不同工作台沿用各自协议的查询参数，避免页面层重复拼接地址。 */
  const url = new URL(workbenchUrl, window.location.origin);
  const taskId = String(params.taskId);
  const itemId = String(params.itemId);
  url.searchParams.set("taskId", taskId);

  if (designerCode === ScenarioDesignerCode.PointCloud3D) {
    url.searchParams.set("clipId", itemId);
    window.open(url.toString(), "_blank", "noopener,noreferrer");
    return;
  }

  url.searchParams.set("itemId", itemId);
  if (designerCode === ScenarioDesignerCode.Image2D) {
    window.open(url.toString(), "_blank", "noopener,noreferrer");
    return;
  }

  if (designerCode === ScenarioDesignerCode.Medical) {
    try {
      const studyInstanceUID =
        await getAnnotationTaskOhifStudyInstanceUidApi(itemId);
      url.searchParams.set("StudyInstanceUIDs", studyInstanceUID);
      window.open(url.toString(), "_blank", "noopener,noreferrer");
    } catch (error: unknown) {
      if (isHandledHttpError(error)) {
        return;
      }
      const errorMessage =
        error instanceof Error && error.message
          ? error.message
          : i18n.global.t("annotationTask.feedback.workbenchFailed");
      message.warning(errorMessage);
    }
    return;
  }

  /** 未单独约定协议的场景沿用 itemId 直接打开。 */
  window.open(url.toString(), "_blank", "noopener,noreferrer");
}

export const commonUtils: CommonUtils = {
  generateId,
  getPublicImageUrl,
  toMap,
  goToScenarioWorkbench,
};
