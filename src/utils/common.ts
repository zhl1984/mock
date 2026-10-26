import { SCENARIO_URL_MAPPING, type SCENARIO_TYPE } from "@/constants/scenario";
import { i18n } from "@/locales";
import { message } from "ant-design-vue";

/** 生成 UUID v4；普通 HTTP 缺少 randomUUID 时仍使用浏览器随机源。 */
export function createUUID(): string {
  // 原生实现仅在 HTTPS 或可信本地地址提供，不能直接假定它存在。
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // 固定 UUID 的版本和变体位，确保回退结果与原生格式兼容。
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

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
  createUUID: typeof createUUID;
  toMap: typeof toMap;
  getPublicImageUrl: typeof getPublicImageUrl;
  goToScenarioWorkbench: typeof goToScenarioWorkbench;
};

/** 工作台跳转所需的业务上下文参数。 */
export interface ScenarioWorkbenchParams {
  taskId: string;
  itemId: string;
  /** 质检任务上下文；普通标注任务不传。 */
  qualityTaskId?: string;
  status?: string;
}

/** 生成兼容 Vite base 配置的 public/images 静态资源地址。 */
export function getPublicImageUrl(path: string): string {
  const imageUrl = `${import.meta.env.BASE_URL}images/${path.replace(/^\/+/, "")}`;
  return `${imageUrl}?v=${encodeURIComponent(__ASSET_VERSION__)}`;
}

/** 根据工作台类型分发入口；医疗工作台下线后统一提示建设中。 */
export function goToScenarioWorkbench(
  designerCode: SCENARIO_TYPE,
  params: ScenarioWorkbenchParams,
): void {
  // 保留接口中的医疗类型，避免旧任务继续跳转到已移除的设计器。
  if (designerCode === "CT_DESIGNER") {
    message.info(i18n.global.t("taskManagement.feedback.projectBuilding"));
    return;
  }
  const workbenchUrl = SCENARIO_URL_MAPPING[designerCode];
  if (!workbenchUrl) {
    message.warning(i18n.global.t("annotationTask.feedback.workbenchFailed"));
    return;
  }

  /** 不同工作台沿用各自协议的查询参数，避免页面层重复拼接地址。 */
  const url = new URL(workbenchUrl, window.location.origin);
  if (designerCode === "3D_DY") {
    url.searchParams.set("taskId", String(params.taskId));
    url.searchParams.set("clipId", String(params.itemId));
    if (params.qualityTaskId) {
      url.searchParams.set("qualityTaskId", String(params.qualityTaskId));
    }
    const modeByStatus: Record<string, string> = params.qualityTaskId
      ? {
          qualityChecking: "qc",
          reworking: "readonly",
          completed: "readonly",
        }
      : {
          qualityChecking: "readonly",
          reworking: "re",
          completed: "readonly",
        };
    const mode = params.status ? modeByStatus[params.status] : undefined;
    if (mode) url.searchParams.set("mode", mode);
  }

  window.open(url.toString(), "_blank", "noopener,noreferrer");
}

export const commonUtils: CommonUtils = {
  createUUID,
  getPublicImageUrl,
  toMap,
  goToScenarioWorkbench,
};
