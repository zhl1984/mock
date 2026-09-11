import { SCENARIO_URL_MAPPING, type SCENARIO_TYPE } from "@/constants/scenario";
import { i18n } from "@/locales";
import { message } from "ant-design-vue";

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

/* 获取场景地址 */
export function goToScenarioWorkbench(
  designerCode: SCENARIO_TYPE,
  params: ScenarioWorkbenchParams,
): void {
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
  } else {
    // 先跳到原型图
    // window.open(
    //   "http://112.124.57.152:8999/chest-ct?StudyInstanceUIDs=1.3.12.2.1107.5.1.4.60175.30000008042114404745300000010",
    //   "_blank",
    //   "noopener,noreferrer",
    // );
    // return;
    url.searchParams.set("taskId", String(params.taskId));
    url.searchParams.set("itemId", String(params.itemId));
    // const StudyInstanceUIDsList = [
    //   "1.2.840.113820.106.2873.120260506084229210",
    //   "1.2.840.113820.106.2616.120260611113313667",
    //   "1.2.840.113820.106.2616.120250810085336067",
    //   "1.2.840.113619.2.334.3.2831194113.531.1774049871.173",
    //   "1.2.840.113704.1.111.10224.1785547841.1",
    // ];
    url.searchParams.set(
      "StudyInstanceUIDs",
      "1.2.840.113820.106.2616.120260611113313667",
      // StudyInstanceUIDsList[
      //   Number(params.itemId || 0) % StudyInstanceUIDsList.length
      // ],
    );
  }

  window.open(url.toString(), "_blank", "noopener,noreferrer");
}

export const commonUtils: CommonUtils = {
  getPublicImageUrl,
  toMap,
  goToScenarioWorkbench,
};
