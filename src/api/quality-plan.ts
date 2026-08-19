import utils from "@/utils";

export type QualityPlanScope = "full" | "sample";

// 执行方式和分配方式由字典驱动，页面模型不锁死未来取值。
export type QualityExecutionMode = string;
export type QualityAssignmentMode = string;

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
};

export type QualityPlanListItem = {
  id: number;
  name: string;
  description: string;
  levelCount: number;
};

export type QualityPlan = {
  id: number;
  name: string;
  description: string;
  levels: QualityPlanLevel[];
};

export type QualityPlanInput = Omit<QualityPlan, "id">;

export type QualityPlanListParams = {
  keyword?: string;
  page?: number;
  pageSize?: number;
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
};

type QualitySchemeLevelRequestDto = Omit<QualitySchemeLevelDto, "id"> & {
  id?: number;
};

type QualitySchemeRequestDto = {
  schemeName: string;
  schemeDescription: string | null;
  levels: QualitySchemeLevelRequestDto[];
};

type QualitySchemeListItemDto = {
  id: number;
  schemeName: string;
  schemeDescription: string | null;
  levelCount: number;
};

type QualitySchemeDetailDto = {
  id: number;
  schemeName: string;
  schemeDescription: string | null;
  levels: QualitySchemeLevelDto[];
};

type QualitySchemePageDto = {
  pageNo: number;
  pageSize: number;
  total: number;
  list: QualitySchemeListItemDto[];
};

type QualitySchemeListQueryDto = {
  keyword?: string;
  pageNo: number;
  pageSize: number;
};

type QualitySchemeResponse<T> = {
  code: string;
  message: string;
  data: T | null;
};

type MockQualitySchemeLevel = QualitySchemeLevelDto & {
  deleted: boolean;
};

type MockQualityScheme = {
  id: number;
  schemeName: string;
  schemeDescription: string | null;
  levels: MockQualitySchemeLevel[];
  deleted: boolean;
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

const MOCK_QUALITY_SCHEME_NAMES = [
  "甲状腺 B 超质量方案",
  "通用图像质量方案",
  "肺部 CT 结节质量方案",
  "胸部 X 光质量方案",
  "脑部 MRI 质量方案",
  "腹部 CT 质量方案",
  "乳腺钼靶质量方案",
  "眼底影像质量方案",
  "皮肤病灶质量方案",
  "病理切片质量方案",
  "心电图质量方案",
  "超声心动图质量方案",
  "肝脏超声质量方案",
  "肾脏超声质量方案",
  "骨科影像质量方案",
  "口腔全景片质量方案",
  "内镜图像质量方案",
  "血细胞图像质量方案",
  "染色体图像质量方案",
  "医学文本质量方案",
  "病例摘要质量方案",
  "语音转写质量方案",
  "多模态数据质量方案",
  "训练集抽检质量方案",
  "验收集终检质量方案",
] as const;

/** 创建覆盖分页和多层级效果的确定性接口形态 Mock 数据。 */
function createMockQualitySchemes(): MockQualityScheme[] {
  let levelId = 1;
  const levelNames = ["初检", "复检", "终检"];
  const samplingRatios = [10, 20, 30, 50];

  return MOCK_QUALITY_SCHEME_NAMES.map((schemeName, index) => {
    const schemeId = index + 1;
    const levelCount = ((index + 1) % 3) + 1;
    const levels = levelNames
      .slice(0, levelCount)
      .map((levelName, levelIndex) => {
        const isFullCheck = levelIndex === 0;

        return {
          id: levelId++,
          levelName,
          levelOrder: levelIndex + 1,
          checkScope: isFullCheck ? "FULL" : "SAMPLED",
          samplingRatio: isFullCheck
            ? 100
            : samplingRatios[(index + levelIndex) % samplingRatios.length]!,
          executionType: "SINGLE",
          assignmentType: "AUTO",
          deleted: false,
        };
      });

    return {
      id: schemeId,
      schemeName,
      schemeDescription:
        schemeId % 7 === 0
          ? null
          : `用于${schemeName.replace("质量方案", "")}标注结果的分层质量检查。`,
      deleted: false,
      levels,
    };
  });
}

// Mock 按正式接口 DTO 存储，避免页面模型掩盖协议差异。
let mockQualitySchemes = createMockQualitySchemes();
let nextQualitySchemeId = mockQualitySchemes.length + 1;
let nextQualitySchemeLevelId =
  mockQualitySchemes.reduce(
    (total, scheme) => total + scheme.levels.length,
    0,
  ) + 1;

/** 创建模块业务错误，统一模拟接口错误响应。 */
function createApiError(code: string, message: string): QualityPlanApiError {
  return new QualityPlanApiError(code, message);
}

/** 将 Mock 执行结果包装为正式接口的统一响应结构。 */
function executeMockRequest<T>(request: () => T): QualitySchemeResponse<T> {
  try {
    return { code: "0", message: "success", data: request() };
  } catch (error) {
    if (error instanceof QualityPlanApiError) {
      return { code: error.code, message: error.message, data: null };
    }

    throw error;
  }
}

/** 解包质量方案统一响应；未知业务码同样保留后端 message。 */
function unwrapQualitySchemeResponse<T>(response: QualitySchemeResponse<T>): T {
  if (response.code !== "0") {
    throw createApiError(response.code, response.message);
  }

  return response.data as T;
}

/** 校验字符串长度，避免 Mock 与正式接口产生不同结果。 */
function validateTextLength(
  value: string,
  fieldName: string,
  minLength: number,
  maxLength: number,
) {
  if (value.length < minLength || value.length > maxLength) {
    throw createApiError(
      "100001",
      `${fieldName}长度需为 ${minLength}～${maxLength} 个字符`,
    );
  }
}

/** 把页面检查范围转换为后端枚举值。 */
function toCheckScopeDto(scope: QualityPlanScope): QualitySchemeCheckScopeDto {
  return scope === "full" ? "FULL" : "SAMPLED";
}

/** 把后端检查范围转换为页面字典值。 */
function fromCheckScopeDto(
  scope: QualitySchemeCheckScopeDto,
): QualityPlanScope {
  return scope === "FULL" ? "full" : "sample";
}

/** 转换当前固定字典值，同时允许未来字典值由模块透传。 */
function toExecutionTypeDto(mode: QualityExecutionMode): string {
  return mode === "single" ? "SINGLE" : mode;
}

/** 转换执行方式响应值，未知值保持不变。 */
function fromExecutionTypeDto(type: string): QualityExecutionMode {
  return type === "SINGLE" ? "single" : type;
}

/** 转换当前固定分配值，同时允许未来字典值由模块透传。 */
function toAssignmentTypeDto(mode: QualityAssignmentMode): string {
  return mode === "automatic" ? "AUTO" : mode;
}

/** 转换分配方式响应值，未知值保持不变。 */
function fromAssignmentTypeDto(type: string): QualityAssignmentMode {
  return type === "AUTO" ? "automatic" : type;
}

/** 将页面提交模型规范化并转换为正式接口请求 DTO。 */
function toQualitySchemeRequestDto(
  input: QualityPlanInput,
): QualitySchemeRequestDto {
  const schemeName = input.name.trim();
  const schemeDescription = input.description.trim();

  validateTextLength(schemeName, "质量方案名称", 1, 50);
  if (schemeDescription.length > 200) {
    throw createApiError("100001", "质量方案描述长度不能超过 200 个字符");
  }
  if (input.levels.length < 1) {
    throw createApiError("100001", "质量方案至少需要一个质检层级");
  }

  const normalizedLevelNames = new Set<string>();
  const levels = input.levels.map((level, index) => {
    const levelName = level.name.trim();

    validateTextLength(levelName, "质检层级名称", 1, 50);
    if (normalizedLevelNames.has(levelName)) {
      throw createApiError("160024", "同一质量方案内的层级名称不能重复");
    }
    normalizedLevelNames.add(levelName);

    const samplingRatio = level.scope === "full" ? 100 : level.sampleRate;
    if (
      samplingRatio === undefined ||
      !Number.isInteger(samplingRatio) ||
      samplingRatio < 1 ||
      samplingRatio > 100
    ) {
      throw createApiError("160025", "抽样比例需为 1～100 的整数");
    }
    if (
      level.id !== undefined &&
      (!Number.isInteger(level.id) || level.id < 1)
    ) {
      throw createApiError("160024", "质检层级 ID 不合法");
    }

    return {
      ...(level.id === undefined ? {} : { id: level.id }),
      levelName,
      levelOrder: index + 1,
      checkScope: toCheckScopeDto(level.scope),
      samplingRatio,
      executionType: toExecutionTypeDto(level.executionMode),
      assignmentType: toAssignmentTypeDto(level.assignmentMode),
    };
  });

  return {
    schemeName,
    schemeDescription: schemeDescription || null,
    levels,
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
  };
}

/** 将列表 DTO 转换为页面列表项。 */
function toQualityPlanListItem(
  item: QualitySchemeListItemDto,
): QualityPlanListItem {
  return {
    id: item.id,
    name: item.schemeName,
    description: item.schemeDescription ?? "",
    levelCount: item.levelCount,
  };
}

/** 将详情 DTO 转换为页面详情模型。 */
function toQualityPlan(detail: QualitySchemeDetailDto): QualityPlan {
  return {
    id: detail.id,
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

/** 返回未逻辑删除的方案，缺失时模拟接口 160023。 */
function findActiveScheme(id: number): MockQualityScheme {
  const scheme = mockQualitySchemes.find(
    (item) => item.id === id && !item.deleted,
  );

  if (!scheme) {
    throw createApiError("160023", "质量方案不存在");
  }

  return scheme;
}

/** 校验未删除方案名称唯一性，更新时排除当前方案。 */
function validateUniqueSchemeName(schemeName: string, currentId?: number) {
  const duplicated = mockQualitySchemes.some(
    (scheme) =>
      !scheme.deleted &&
      scheme.id !== currentId &&
      scheme.schemeName === schemeName,
  );

  if (duplicated) {
    throw createApiError("160022", "质量方案名称已存在");
  }
}

/** 把未删除 Mock 记录转换为正式详情 DTO。 */
function toDetailDto(scheme: MockQualityScheme): QualitySchemeDetailDto {
  return {
    id: scheme.id,
    schemeName: scheme.schemeName,
    schemeDescription: scheme.schemeDescription,
    levels: scheme.levels
      .filter((level) => !level.deleted)
      .map(({ deleted: _deleted, ...level }) => level),
  };
}

/** 分页查询质量方案，按正式接口参数和列表结构返回。 */
export async function getQualityPlanListApi(
  params: QualityPlanListParams = {},
): Promise<QualityPlanListResult> {
  const query: QualitySchemeListQueryDto = {
    keyword: params.keyword?.trim(),
    pageNo: params.page ?? QUALITY_PLAN_DEFAULT_PAGE,
    pageSize: params.pageSize ?? QUALITY_PLAN_DEFAULT_PAGE_SIZE,
  };
  const response = executeMockRequest<QualitySchemePageDto>(() => {
    if ((query.keyword?.length ?? 0) > 100) {
      throw createApiError("100001", "质量方案关键字长度不能超过 100 个字符");
    }
    if (!Number.isInteger(query.pageNo) || query.pageNo < 1) {
      throw createApiError("100001", "页码必须为正整数");
    }
    if (!Number.isInteger(query.pageSize) || query.pageSize < 1) {
      throw createApiError("100001", "每页条数必须为正整数");
    }

    const keyword = query.keyword?.toLocaleLowerCase() ?? "";
    const filteredSchemes = mockQualitySchemes.filter((scheme) => {
      if (scheme.deleted) {
        return false;
      }
      if (!keyword) {
        return true;
      }

      const searchableText = [
        scheme.schemeName,
        scheme.schemeDescription ?? "",
        ...scheme.levels
          .filter((level) => !level.deleted)
          .map((level) => level.levelName),
      ]
        .join(" ")
        .toLocaleLowerCase();
      return searchableText.includes(keyword);
    });
    const startIndex = (query.pageNo - 1) * query.pageSize;
    const list = filteredSchemes
      .slice(startIndex, startIndex + query.pageSize)
      .map((scheme) => ({
        id: scheme.id,
        schemeName: scheme.schemeName,
        schemeDescription: scheme.schemeDescription,
        levelCount: scheme.levels.filter((level) => !level.deleted).length,
      }));

    return {
      pageNo: query.pageNo,
      pageSize: query.pageSize,
      total: filteredSchemes.length,
      list,
    };
  });
  const page = unwrapQualitySchemeResponse(response);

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
  const response = executeMockRequest(() => toDetailDto(findActiveScheme(id)));
  return utils.cloneDeep(toQualityPlan(unwrapQualitySchemeResponse(response)));
}

/** 新增质量方案，新增层级由服务端语义生成 ID。 */
export async function createQualityPlanApi(
  input: QualityPlanInput,
): Promise<QualityPlan> {
  const response = executeMockRequest<QualitySchemeDetailDto>(() => {
    const request = toQualitySchemeRequestDto(input);
    validateUniqueSchemeName(request.schemeName);

    const scheme: MockQualityScheme = {
      id: nextQualitySchemeId++,
      schemeName: request.schemeName,
      schemeDescription: request.schemeDescription,
      deleted: false,
      levels: request.levels.map((level) => ({
        ...level,
        id: nextQualitySchemeLevelId++,
        deleted: false,
      })),
    };
    mockQualitySchemes = [scheme, ...mockQualitySchemes];
    return toDetailDto(scheme);
  });

  return utils.cloneDeep(toQualityPlan(unwrapQualitySchemeResponse(response)));
}

/** 整体更新质量方案，未出现在请求中的旧层级执行逻辑删除。 */
export async function updateQualityPlanApi(
  id: number,
  input: QualityPlanInput,
): Promise<QualityPlan> {
  const response = executeMockRequest<QualitySchemeDetailDto>(() => {
    const scheme = findActiveScheme(id);
    const request = toQualitySchemeRequestDto(input);
    validateUniqueSchemeName(request.schemeName, id);

    const activeLevelIds = new Set(
      scheme.levels.filter((level) => !level.deleted).map((level) => level.id),
    );
    const requestedLevelIds = request.levels
      .map((level) => level.id)
      .filter((levelId): levelId is number => levelId !== undefined);
    if (
      new Set(requestedLevelIds).size !== requestedLevelIds.length ||
      requestedLevelIds.some((levelId) => !activeLevelIds.has(levelId))
    ) {
      throw createApiError("160024", "质检层级配置不合法");
    }

    scheme.levels = scheme.levels.map((level) => ({
      ...level,
      deleted: level.deleted || !requestedLevelIds.includes(level.id),
    }));
    request.levels.forEach((level) => {
      if (level.id === undefined) {
        scheme.levels.push({
          ...level,
          id: nextQualitySchemeLevelId++,
          deleted: false,
        });
        return;
      }

      const currentLevel = scheme.levels.find((item) => item.id === level.id);
      if (currentLevel) {
        Object.assign(currentLevel, level, { deleted: false });
      }
    });
    scheme.schemeName = request.schemeName;
    scheme.schemeDescription = request.schemeDescription;
    return toDetailDto(scheme);
  });

  return utils.cloneDeep(toQualityPlan(unwrapQualitySchemeResponse(response)));
}

/** 逻辑删除指定质量方案，并同步逻辑删除其有效层级。 */
export async function deleteQualityPlanApi(id: number): Promise<void> {
  const response = executeMockRequest<null>(() => {
    const scheme = findActiveScheme(id);
    scheme.deleted = true;
    scheme.levels = scheme.levels.map((level) => ({ ...level, deleted: true }));
    return null;
  });

  unwrapQualitySchemeResponse(response);
}

/** 返回可展示的模块错误信息，非模块错误使用调用方兜底文案。 */
export function getQualityPlanErrorMessage(
  error: unknown,
  fallbackMessage: string,
): string {
  return error instanceof QualityPlanApiError ? error.message : fallbackMessage;
}
