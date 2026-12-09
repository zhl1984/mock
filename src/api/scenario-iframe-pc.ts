import http from "@/api/http";
import {
  requiredData,
  type ScenarioIframeAnnotationObject,
  type ScenarioIframeAnnotationsQuery,
  type ScenarioIframeAnnotationsResult,
  type ScenarioIframeGlobalLabelAttribute,
  type ScenarioIframeId,
  type ScenarioIframeResponse,
  type ScenarioIframeSaveAnnotationsInput,
} from "./scenario-iframe";

/** PC 当前部署仍使用旧帧结果协议，对象内容保持正式 keyFrame 契约。 */
export interface RoadPcAnnotationsResult {
  itemId: number;
  annotationResultId: number;
  list: { frameId: number; objects: ScenarioIframeAnnotationObject[] }[];
  globalLabelAttributes: ScenarioIframeGlobalLabelAttribute[] | null;
}

/** 旧查询保留模型及删除记录，由共享会话统一计算有效对象。 */
export async function queryRoadPcAnnotations(
  taskId: ScenarioIframeId,
  itemId: ScenarioIframeId,
  input: ScenarioIframeAnnotationsQuery,
): Promise<ScenarioIframeAnnotationsResult> {
  const data = requiredData(
    await http.post<ScenarioIframeResponse<RoadPcAnnotationsResult>>(
      `/production/annotation-tasks/${taskId}/items/${itemId}/annotation-results/query`,
      { frameIds: input.scope.frameIds ?? [], clearDeletes: false },
    ),
  );
  if (!Array.isArray(data.list) || data.globalLabelAttributes === undefined)
    throw new Error("PC 标注结果缺少 list 或 globalLabelAttributes");
  return {
    itemId: data.itemId,
    annotationResultId: data.annotationResultId,
    scope: input.scope,
    FRAME: data.list,
    GLOBAL: data.globalLabelAttributes ?? [],
  };
}

/** 只转换分区包装；完整对象 JSON、身份及关键帧原样提交旧接口。 */
export async function saveRoadPcAnnotations(
  taskId: ScenarioIframeId,
  itemId: ScenarioIframeId,
  input: ScenarioIframeSaveAnnotationsInput,
): Promise<boolean> {
  return requiredData(
    await http.post<ScenarioIframeResponse<boolean>>(
      `/production/annotation-tasks/${taskId}/items/${itemId}/annotation-results/save`,
      {
        frames: input.FRAME ?? [],
        clearDeletes: false,
        ...(input.GLOBAL
          ? {
              globalLabelAttributes: input.GLOBAL.map(
                ({ id, name, labelId, labelAttributes }) => ({
                  ...(id != null ? { id } : {}),
                  name,
                  labelId,
                  labelAttributes,
                }),
              ),
            }
          : {}),
      },
    ),
  );
}
