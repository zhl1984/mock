import http from "@/api/http";
import utils from "@/utils";

export type QualityPlanScope = "full" | "sample";

// 执行方式和分配方式由字典驱动，页面模型不锁死未来取值。
export type QualityExecutionMode = string;
export type QualityAssignmentMode = string;
export type QualityPlanDataFlow = "selfReview";
export type QualityPlanReviewMode = "ORIGINAL_REVIEWER" | "TEAM_REVIEWER";

export type QualityPlanDictionaryOption = {
  value: string;
  labelKey: string;
};

export const QUALITY_PLAN_DEFAULT_PAGE = 1;
export const QUALITY_PLAN_DEFAULT_PAGE_SIZE = 20;

export const QUALITY_PLAN_SCOPE_OPTIONS = [
  { value: "full", labelKey: "qualityPlan.scope.full" },
  { value: "sample", labelKey: "qualityPlan.scope.sample" },
] as const satisfies readonly QualityPlanDictionaryOption[];

export const QUALITY_EXECUTION_MODE_OPTIONS = [
  { value: "single", labelKey: "qualityPlan.executionMode.single" },
] as const satisfies readonly QualityPlanDictionaryOption[];

export const QUALITY_ASSIGNMENT_MODE_OPTIONS = [
  { value: "automatic", labelKey: "qualityPlan.assignmentMode.automatic" },
] as const satisfies readonly QualityPlanDictionaryOption[];

export type QualityPlanLevel = {
  id?: number;
  draftKey: string;
  name: string;
  levelOrder: number;
  scope: QualityPlanScope;
  sampleRate?: number;
  executionMode: QualityExecutionMode;
  assignmentMode: QualityAssignmentMode;
  /** 新设计稿中的节点流转方式；接口字段上线前仅供表单本地展示。 */
  dataFlow?: QualityPlanDataFlow;
};

export type QualityPlanListItem = {
  dataFlow: QualityPlanDataFlow;
  id: number;
  name: string;
  description: string;
  levelCount: number;
};

export type QualityPlan = {
  id: number;
  versionId: number;
  name: string;
  description: string;
  levels: QualityPlanLevel[];
};

export type QualityPlanInput = Omit<QualityPlan, "id" | "versionId">;

export type QualityPlanListParams = {
  keyword?: string;
  levelCount?: number[];
  page?: number;
  pageSize?: number;
  reviewMode?: QualityPlanReviewMode[];
};

export type QualityPlanListResult = {
  list: QualityPlanListItem[];
  total: number;
  page: number;
  pageSize: number;
};

type QualitySchemeCheckScopeDto = "FULL" | "SAMPLED";

type QualitySchemeLevelDto = {
  id: number;
  levelName: string;
  levelOrder: number;
  checkScope: QualitySchemeCheckScopeDto;
  samplingRatio: number;
  executionType: string;
  assignmentType: string;
  reviewMode: "ORIGINAL_REVIEWER";
};

type QualitySchemeLevelRequestDto = {
  levelName: string;
  samplingRatio: number;
  reviewMode: "ORIGINAL_REVIEWER";
};

type QualitySchemeRequestDto = {
  schemeName: string;
  schemeDescription: string | null;
  levels: QualitySchemeLevelRequestDto[];
  versionId?: number;
};

type QualitySchemeListItemDto = {
  id: number;
  schemeName: string;
  schemeDescription?: string | null;
  levelCount: number;
  reviewModes: Array<"ORIGINAL_REVIEWER">;
};

type QualitySchemeDetailDto = {
  id: number;
  schemeName: string;
  schemeDescription?: string | null;
  levels: QualitySchemeLevelDto[];
  versionId: number;
};

type QualitySchemePageDto = {
  pageNo: number;
  pageSize: number;
  total: number;
  list: QualitySchemeListItemDto[];
};

type QualitySchemeResponse<T> = {
  code: string | number;
  message?: string;
  data: T | null;
};

/** 质量方案业务错误，保留后端 code 和可直接展示的 message。 */
export class QualityPlanApiError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "QualityPlanApiError";
    this.code = code;
  }
}

/** 把后端检查范围转换为页面字典值。 */
function fromCheckScopeDto(
  scope: QualitySchemeCheckScopeDto,
): QualityPlanScope {
  return scope === "FULL" ? "full" : "sample";
}

/** 转换执行方式响应值，未知值保持不变。 */
function fromExecutionTypeDto(type: string): QualityExecutionMode {
  return type === "SINGLE" ? "single" : type;
}

/** 转换分配方式响应值，未知值保持不变。 */
function fromAssignmentTypeDto(type: string): QualityAssignmentMode {
  return type === "AUTO" ? "automatic" : type;
}

/** 校验字符串长度，尽早给表单返回与接口契约一致的提示。 */
function validateTextLength(
  value: string,
  fieldName: string,
  minLength: number,
  maxLength: number,
) {
  if (value.length < minLength || value.length > maxLength) {
    throw new QualityPlanApiError(
      "100001",
      `${fieldName}长度需为 ${minLength}～${maxLength} 个字符`,
    );
  }
}

/** 将页面提交模型规范化并转换为正式接口请求 DTO。 */
function toQualitySchemeRequestDto(
  input: QualityPlanInput,
  versionId?: number,
): QualitySchemeRequestDto {
  const schemeName = input.name.trim();
  const schemeDescription = input.description.trim();

  validateTextLength(schemeName, "质检方案名称", 1, 50);
  if (schemeDescription.length > 200) {
    throw new QualityPlanApiError(
      "100001",
      "质检方案描述长度不能超过 200 个字符",
    );
  }
  if (input.levels.length < 1) {
    throw new QualityPlanApiError("100001", "质检方案至少需要一个质检层级");
  }

  const normalizedLevelNames = new Set<string>();
  const levels = input.levels.map((level) => {
    const levelName = level.name.trim();

    validateTextLength(levelName, "质检层级名称", 1, 50);
    if (normalizedLevelNames.has(levelName)) {
      throw new QualityPlanApiError(
        "160024",
        "同一质检方案内的层级名称不能重复",
      );
    }
    normalizedLevelNames.add(levelName);

    const samplingRatio = level.scope === "full" ? 100 : level.sampleRate;
    if (
      samplingRatio === undefined ||
      !Number.isInteger(samplingRatio) ||
      samplingRatio < 1 ||
      samplingRatio > 100
    ) {
      throw new QualityPlanApiError("160025", "抽样比例需为 1～100 的整数");
    }
    return {
      levelName,
      samplingRatio,
      reviewMode: "ORIGINAL_REVIEWER" as const,
    };
  });

  return {
    schemeName,
    schemeDescription: schemeDescription || null,
    levels,
    ...(versionId === undefined ? {} : { versionId }),
  };
}

/** 将层级 DTO 转换为页面模型，并生成稳定的 Vue key。 */
function toQualityPlanLevel(level: QualitySchemeLevelDto): QualityPlanLevel {
  return {
    id: level.id,
    draftKey: `quality-plan-level-${level.id}`,
    name: level.levelName,
    levelOrder: level.levelOrder,
    scope: fromCheckScopeDto(level.checkScope),
    sampleRate: level.samplingRatio,
    executionMode: fromExecutionTypeDto(level.executionType),
    assignmentMode: fromAssignmentTypeDto(level.assignmentType),
    dataFlow: "selfReview",
  };
}

/** 将列表 DTO 转换为页面列表项。 */
function toQualityPlanListItem(
  item: QualitySchemeListItemDto,
): QualityPlanListItem {
  return {
    dataFlow: "selfReview",
    id: item.id,
    name: item.schemeName,
    description: item.schemeDescription ?? "",
    levelCount: item.levelCount,
  };
}

/** 将详情 DTO 转换为页面详情模型。 */
function toQualityPlan(detail: QualitySchemeDetailDto): QualityPlan {
  if (!Number.isInteger(detail.versionId) || detail.versionId < 1) {
    throw new QualityPlanApiError("INVALID_RESPONSE", "质量方案版本数据无效");
  }
  if (!Array.isArray(detail.levels)) {
    throw new QualityPlanApiError("INVALID_RESPONSE", "质量方案节点数据无效");
  }
  return {
    id: detail.id,
    versionId: detail.versionId,
    name: detail.schemeName,
    description: detail.schemeDescription ?? "",
    levels: detail.levels
      .slice()
      .sort(
        (left, right) =>
          left.levelOrder - right.levelOrder || left.id - right.id,
      )
      .map(toQualityPlanLevel),
  };
}

/** 解包统一响应，覆盖业务失败码和成功但 data 为空的异常响应。 */
function unwrapQualitySchemeResponse<T>(
  response: QualitySchemeResponse<T>,
  emptyDataMessage: string,
): T {
  if (String(response.code) !== "0") {
    throw new QualityPlanApiError(
      String(response.code),
      response.message ?? "质量方案接口请求失败",
    );
  }
  if (response.data === null || response.data === undefined) {
    throw new QualityPlanApiError("INVALID_RESPONSE", emptyDataMessage);
  }

  return response.data;
}

/** 分页查询质量方案，显式传递产品确认的默认每页 20 条。 */
export async function getQualityPlanListApi(
  params: QualityPlanListParams = {},
): Promise<QualityPlanListResult> {
  const pageNo = params.page ?? QUALITY_PLAN_DEFAULT_PAGE;
  const pageSize = params.pageSize ?? QUALITY_PLAN_DEFAULT_PAGE_SIZE;
  // 节点层数支持多选和 0，但任一非法值都不能发送给分页接口。
  if (
    params.levelCount?.some(
      (levelCount) => !Number.isSafeInteger(levelCount) || levelCount < 0,
    )
  ) {
    throw new QualityPlanApiError("100001", "节点数量必须为非负整数");
  }
  const response = await http.get<QualitySchemeResponse<QualitySchemePageDto>>(
    "/quality-schemes",
    {
      params: {
        keyword: params.keyword?.trim() || undefined,
        ...(params.levelCount?.length
          ? { levelCount: params.levelCount.join(",") }
          : {}),
        pageNo,
        pageSize,
        ...(params.reviewMode?.length
          ? { reviewMode: params.reviewMode.join(",") }
          : {}),
      },
      redirectOnNotFound: false,
    },
  );
  const page = unwrapQualitySchemeResponse(
    response.data,
    "质量方案列表数据为空",
  );
  if (!Array.isArray(page.list)) {
    throw new QualityPlanApiError("INVALID_RESPONSE", "质量方案列表结构无效");
  }

  return {
    list: page.list.map(toQualityPlanListItem),
    total: page.total,
    page: page.pageNo,
    pageSize: page.pageSize,
  };
}

/** 查询指定质量方案详情，并转换为页面模型。 */
export async function getQualityPlanDetailApi(
  id: number,
): Promise<QualityPlan> {
  const response = await http.get<
    QualitySchemeResponse<QualitySchemeDetailDto>
  >(`/quality-schemes/${id}`, { redirectOnNotFound: false });
  return utils.cloneDeep(
    toQualityPlan(
      unwrapQualitySchemeResponse(response.data, "质量方案详情数据为空"),
    ),
  );
}

/** 新增质量方案，页面模型在 API 边界转换为正式请求 DTO。 */
export async function createQualityPlanApi(
  input: QualityPlanInput,
): Promise<QualityPlan> {
  const response = await http.post<
    QualitySchemeResponse<QualitySchemeDetailDto>
  >("/quality-schemes", toQualitySchemeRequestDto(input), {
    redirectOnNotFound: false,
  });
  return utils.cloneDeep(
    toQualityPlan(
      unwrapQualitySchemeResponse(response.data, "新增质量方案未返回数据"),
    ),
  );
}

/** 携带当前版本整体更新方案；服务端按节点数组顺序生成新版本。 */
export async function updateQualityPlanApi(
  id: number,
  versionId: number,
  input: QualityPlanInput,
): Promise<QualityPlan> {
  if (!Number.isInteger(versionId) || versionId < 1) {
    throw new QualityPlanApiError("160036", "质量方案版本不能为空");
  }
  const response = await http.put<
    QualitySchemeResponse<QualitySchemeDetailDto>
  >(`/quality-schemes/${id}`, toQualitySchemeRequestDto(input, versionId), {
    redirectOnNotFound: false,
  });
  return utils.cloneDeep(
    toQualityPlan(
      unwrapQualitySchemeResponse(response.data, "更新质量方案未返回数据"),
    ),
  );
}

/** 逻辑删除指定质量方案，成功响应的 data 按接口契约为 null。 */
export async function deleteQualityPlanApi(id: number): Promise<void> {
  const response = await http.delete<QualitySchemeResponse<null>>(
    `/quality-schemes/${id}`,
    { redirectOnNotFound: false },
  );
  if (String(response.data.code) !== "0") {
    throw new QualityPlanApiError(
      String(response.data.code),
      response.data.message ?? "删除质量方案失败",
    );
  }
}

/** 返回接口或模块错误的可展示信息，非项目错误码直接透传 message。 */
export function getQualityPlanErrorMessage(
  error: unknown,
  fallbackMessage: string,
): string {
  if (error instanceof QualityPlanApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "object" && error !== null) {
    const responseData = (error as { response?: { data?: unknown } }).response
      ?.data;
    if (
      typeof responseData === "object" &&
      responseData !== null &&
      "message" in responseData &&
      typeof responseData.message === "string"
    ) {
      return responseData.message;
    }
  }

  return fallbackMessage;
}
