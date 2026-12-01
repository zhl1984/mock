import type {
  LabelTemplateDetail,
  SaveLabelTemplateInput,
} from "@/types/label-template";
import {
  fromTemplateDetailDto,
  parseTemplateDetailDto,
  TemplateContractError,
  toTemplateDetailDto,
} from "@/api/label-template/codec";

/** 保存错误位置，界面保留输入原文并展示本地化错误。 */
export class TemplateJsonError extends Error {
  constructor(
    public path: string,
    public messageKey: string,
  ) {
    super(messageKey);
  }
}

/** JSON 和接口共用完整详情转换，正式结构变更只需调整 API codec。 */
export function serializeTemplateJson(detail: LabelTemplateDetail): string {
  return JSON.stringify(toTemplateDetailDto(detail), null, 2);
}

/**
 * JSON 元数据仅供核对，不允许修改模板身份、类型、描述和版本。
 * config 扩展交给 API codec 保留；业务必填等校验仍留在手动保存流程。
 */
export function parseTemplateJson(
  text: string,
  current: LabelTemplateDetail,
): SaveLabelTemplateInput {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new TemplateJsonError("$", "labelTemplate.editor.jsonErrors.syntax");
  }
  try {
    const dto = parseTemplateDetailDto(value, true);
    const original = toTemplateDetailDto(current);
    for (const key of [
      "id",
      "dataTypeId",
      "dataTypeName",
      "dataTypeCode",
      "description",
      "versionId",
    ] as const) {
      if (dto[key] !== original[key])
        throw new TemplateContractError(`$.${key}`, "unknownField");
    }
    const detail = fromTemplateDetailDto(dto);
    return {
      name: detail.name,
      modelMatched: detail.modelMatched,
      labels: detail.labels,
      globalLabels: detail.globalLabels,
      actionSegments: detail.actionSegments,
      mappings: detail.mappings,
    };
  } catch (error) {
    if (error instanceof TemplateContractError)
      throw new TemplateJsonError(
        error.path,
        `labelTemplate.editor.jsonErrors.${error.kind}`,
      );
    throw error;
  }
}
