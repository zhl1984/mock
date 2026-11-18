import http, { getHttpResponseMessage } from "./http";
import { i18n } from "@/locales";

/** 项目状态；PENDING 为 v0.8 创建流程新增的初始状态（项目创建后未开始）。 */
export type ProjectStatus =
  | "PENDING"
  | "PROCESSING"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED";
export interface ProjectListItem {
  projectId: number;
  projectCode: string;
  projectName: string;
  /** 项目描述；新建时选填，列表按后端 projectDesc 字段原样返回。 */
  projectDesc: string;
  deadline: string;
  dataCount: number;
  batchSize: number;
  /** 项目类型分类名称；两个列表口径统一，后端可空，为空时页面展示占位符。 */
  projectTypeCategory: string | null;
  projectStatus: ProjectStatus;
  iterationEnabled: boolean;
}
export interface ProjectListQuery {
  ascSort?: boolean;
  keyword?: string;
  status?: ProjectStatus | ProjectStatus[];
  iterationEnabled?: boolean | boolean[];
  pageNo: number;
  pageSize: number;
  sortField?: "deadline";
}
export interface ProjectListResult {
  pageNo: number;
  pageSize: number;
  total: number;
  list: ProjectListItem[];
}
export interface ProjectStatistics {
  /** 项目总数；后端返回大写 TOTAL，与各状态桶命名保持一致。 */
  TOTAL: number;
  PROCESSING: number;
  RUNNING: number;
  COMPLETED: number;
  FAILED: number;
}
export interface ProjectIterationConfig {
  targetAccuracy: number;
  maxRounds: number;
}
export type IterationStatus =
  | "NOT_STARTED"
  | "SELECTING"
  | "PRE_LABELING"
  | "MANUAL_REVIEWING"
  | "TRAINING"
  | "VERSION_CONFIRMING"
  | "FULL_PRE_LABELING"
  | "COMPLETED"
  | "FAILED";
export interface ProjectIteration {
  iterationId: number;
  projectCode: string;
  runId: number;
  roundNo: number;
  modelId: number;
  modelVersionNo: string;
  nextModelVersionNo: string;
  status: IterationStatus;
  accuracy: number | null;
  accuracyDelta: number | null;
  stopReason: string | null;
  manualCount: number;
  preLabelCount: number;
}
/** v0.8 新建项目页聚合后的前端业务模型；日期区间等与后端字段的差异在 API 层转换。 */
export interface CreateProjectInput {
  projectName: string;
  /** 场景类型编码（/projects/scene-types 返回的 code）。 */
  sceneCode: string;
  /** 项目类型（标注设计器）id；本页为单选。 */
  annotationTypeId: number;
  /** 起止日期 [开始, 截止]，格式 YYYY-MM-DD。 */
  dateRange: [string, string];
  /** 项目描述；选填，为空时提交空串。 */
  projectDesc: string;
  datasetId: number;
  /** 每批样本数，正整数。 */
  batchSize: number;
  labelTemplateId: number;
  qualitySchemeId: number;
  annotatorUserIds: number[];
  /** 质检员分配；key 为质检层级 levelOrder，value 为该层级质检员 id 列表。 */
  qualityUserIds: Record<string, number[]>;
  /** 模型预标注开关。 */
  prelabelEnabled: boolean;
  /** SALT 自主学习（自迭代）开关。 */
  iterationEnabled: boolean;
  /** 达标准确度 1～100 整数；开关关闭时可为空且不发送。 */
  targetAccuracy?: number;
  /** 轮数上限正整数；开关关闭时可为空且不发送。 */
  maxRounds?: number;
}

/** /projects 创建请求体（后端 v0.8 契约）；仅 API 层内部使用。 */
interface CreateProjectRequestDto {
  projectName: string;
  sceneCode: string;
  annotationTypeId: number;
  startTime: string;
  deadline: string;
  projectDesc: string;
  datasetId: number;
  batchSize: number;
  labelTemplateId: number;
  qualitySchemeId: number;
  annotatorUserIds: number[];
  qualityUserIds: Record<string, number[]>;
  prelabelEnabled: boolean;
  iterationEnabled: boolean;
  /** 开关关闭时配置字段可为空（不发送）；开启时两项均必填。 */
  iterationConfig: {
    targetAccuracy?: number;
    maxRounds?: number;
  };
}
/** 项目详情（GET /projects/{projectCode} 响应结构，v0.8 实测契约）。 */
export interface ProjectDetail extends ProjectListItem {
  /** Whether the project enables the learning atlas; omitted means disabled. */
  visualizationEnabled?: boolean | null;
  ownerUserId: number;
  ownerUserName?: string;
  startTime: string;
  sceneCode: string;
  sceneName?: string;
  annotationTypeId: number;
  labelTemplateId: number;
  qualitySchemeId: number;
  datasetId: number;
  dataType: string;
  /** 项目成员列表；后端可能返回 null，消费方按空列表兜底。 */
  members: ProjectMember[] | null;
  prelabelEnabled: boolean;
  errorMessage?: string | null;
  iterationConfig?: ProjectIterationConfig | null;
}
interface ApiResponse<T> {
  code: string | number;
  message?: string;
  data?: T | null;
}

/** 项目已登记的成员关系；同一用户可以在不同角色或质检层级重复出现。 */
export interface ProjectMember {
  id: number;
  userId: number;
  userName: string | null;
  memberRole: "ANNOTATOR" | "QUALITY";
  qaLevel: number | null;
  groupId: number | null;
}

/** 按项目业务编码查询不分页成员列表；保留用户身份、角色和关系信息。 */
export async function getProjectMembersApi(
  projectCode: string,
): Promise<ProjectMember[]> {
  const response = await http.get<ApiResponse<ProjectMember[]>>(
    `/projects/${encodeURIComponent(projectCode)}/members`,
    { redirectOnNotFound: false },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("projectManagement.detail.feedback.memberLoadFailed"),
    );
  }
  const members = response.data.data ?? [];
  // 拒绝不完整身份和未知角色，避免将错误用户加入指派候选列表。
  if (
    !Array.isArray(members) ||
    members.some(
      (member) =>
        !member ||
        !Number.isSafeInteger(member.id) ||
        !Number.isSafeInteger(member.userId) ||
        member.userId <= 0 ||
        (member.userName !== null && typeof member.userName !== "string") ||
        !["ANNOTATOR", "QUALITY"].includes(member.memberRole),
    )
  ) {
    throw new Error(
      i18n.global.t("projectManagement.detail.feedback.memberLoadFailed"),
    );
  }
  return members;
}

/** 分页查询项目列表，支持筛选及按截止时间服务端排序，并返回后端分页结果。 */
export async function getProjectListApi(
  query: ProjectListQuery,
): Promise<ProjectListResult> {
  const response = await http.get<ApiResponse<ProjectListResult>>("/projects", {
    // 多选字段使用英文逗号分隔，单值与布尔 false 保持兼容。
    params: {
      ...query,
      status: Array.isArray(query.status)
        ? query.status.join(",") || undefined
        : query.status,
      iterationEnabled: Array.isArray(query.iterationEnabled)
        ? query.iterationEnabled.join(",") || undefined
        : query.iterationEnabled,
    },
  });
  if (String(response.data.code) !== "0" || !response.data.data)
    throw new Error(
      response.data.message ||
        i18n.global.t("projectManagement.feedback.listFailed"),
    );
  return { ...response.data.data, list: response.data.data.list ?? [] };
}

/** 查询项目状态统计数据。 */
export async function getProjectStatisticsApi(): Promise<ProjectStatistics> {
  const response = await http.get<ApiResponse<ProjectStatistics>>(
    "/projects/statistics",
  );
  if (String(response.data.code) !== "0" || !response.data.data)
    throw new Error(
      response.data.message ||
        i18n.global.t("projectManagement.feedback.statisticsFailed"),
    );
  return response.data.data;
}

/** 删除指定项目。 */
export async function deleteProjectApi(projectCode: string): Promise<boolean> {
  const response = await http.delete<ApiResponse<boolean>>(
    `/projects/${projectCode}`,
  );
  if (String(response.data.code) !== "0")
    throw new Error(
      response.data.message ||
        i18n.global.t("projectManagement.feedback.deleteFailed"),
    );
  return response.data.data === true;
}

/** 查询项目详情，返回用于查看弹窗初始化的详情对象。 */
export async function getProjectDetailApi(
  projectCode: string,
): Promise<ProjectDetail> {
  const response = await http.get<ApiResponse<ProjectDetail>>(
    `/projects/${projectCode}`,
  );
  if (String(response.data.code) !== "0" || !response.data.data)
    throw new Error(
      response.data.message ||
        i18n.global.t("projectManagement.feedback.detailFailed"),
    );
  return response.data.data;
}

/** v0.8 编辑页回填草稿：与新建页六模块草稿字段对齐，由详情响应在 API 层转换得到。 */
export interface ProjectEditDraft {
  projectName: string;
  sceneCode: string;
  annotationTypeId: number;
  /** 起止日期 [开始, 截止]，由详情 startTime/deadline 组合，格式 YYYY-MM-DD。 */
  dateRange: [string, string];
  projectDesc: string;
  datasetId: number;
  batchSize: number;
  /** 标签模版候选 id 为字符串（模版模块契约），数字 id 转字符串以匹配候选。 */
  labelTemplateId: string;
  qualitySchemeId: number;
  annotatorUserIds: number[];
  /** 质检员分配；key 为质检层级 levelOrder（与详情成员 qaLevel 对应）。 */
  qualityUserIds: Record<string, number[]>;
  prelabelEnabled: boolean;
  iterationEnabled: boolean;
  targetAccuracy?: number;
  maxRounds?: number;
}

/** 编辑草稿加载失败错误：文案由页面统一展示，附带重试入口。 */
function toEditDraftFailedError(): Error {
  return new Error(i18n.global.t("projectManagement.create.editLoadFailed"));
}

/** 校验详情协议字段并转换为编辑草稿；结构异常时拒绝，不回填残缺数据。 */
function toProjectEditDraft(detail: ProjectDetail): ProjectEditDraft {
  // 必填回填字段逐项校验：任一缺失都会导致模块无法完整回显，直接判为加载失败。
  if (
    !detail ||
    typeof detail.projectName !== "string" ||
    !detail.projectName ||
    typeof detail.startTime !== "string" ||
    !detail.startTime ||
    typeof detail.deadline !== "string" ||
    !detail.deadline ||
    typeof detail.sceneCode !== "string" ||
    !detail.sceneCode ||
    !Number.isSafeInteger(detail.annotationTypeId) ||
    !Number.isSafeInteger(detail.datasetId) ||
    !Number.isSafeInteger(detail.batchSize) ||
    !Number.isSafeInteger(detail.labelTemplateId) ||
    !Number.isSafeInteger(detail.qualitySchemeId)
  ) {
    throw toEditDraftFailedError();
  }
  // members 为 null 时按空列表处理；结构异常的成员关系会导致提交丢失既有成员，同样拒绝。
  const members = Array.isArray(detail.members) ? detail.members : [];
  if (
    members.some(
      (member) =>
        !member ||
        !Number.isSafeInteger(member.userId) ||
        member.userId <= 0 ||
        !["ANNOTATOR", "QUALITY"].includes(member.memberRole) ||
        !(member.qaLevel === null || Number.isSafeInteger(member.qaLevel)),
    )
  ) {
    throw toEditDraftFailedError();
  }
  const { annotatorUserIds, qualityUserIds } =
    toProjectMemberSelection(members);
  return {
    projectName: detail.projectName,
    sceneCode: detail.sceneCode,
    annotationTypeId: detail.annotationTypeId,
    dateRange: [detail.startTime, detail.deadline],
    projectDesc: detail.projectDesc ?? "",
    datasetId: detail.datasetId,
    batchSize: detail.batchSize,
    labelTemplateId: String(detail.labelTemplateId),
    qualitySchemeId: detail.qualitySchemeId,
    annotatorUserIds,
    qualityUserIds,
    prelabelEnabled: detail.prelabelEnabled === true,
    iterationEnabled: detail.iterationEnabled === true,
    targetAccuracy: detail.iterationConfig?.targetAccuracy ?? undefined,
    maxRounds: detail.iterationConfig?.maxRounds ?? undefined,
  };
}

/**
 * 查询项目详情并转换为编辑页回填草稿（v0.8 编辑模式）。
 * 用途：项目列表「编辑」进入新建页编辑模式时回填六个模块。
 * 参数：projectCode 项目业务编码；复用 GET /projects/{projectCode} 详情接口。
 * 返回：ProjectEditDraft；协议字段缺失或成员结构异常时抛错，由页面展示失败与重试。
 */
export async function getProjectEditDraftApi(
  projectCode: string,
): Promise<ProjectEditDraft> {
  const detail = await getProjectDetailApi(projectCode);
  return toProjectEditDraft(detail);
}

/**
 * 将项目成员列表拆分为标注员集合与按质检层级分组的审核员集合。
 * 业务规则：ANNOTATOR 按角色收集团队成员；QUALITY 按 qaLevel（对应质检层级 levelOrder）
 * 分组，key 为层级的字符串形式；qaLevel 缺失的异常质检成员不进入分组。
 */
export function toProjectMemberSelection(members: readonly ProjectMember[]): {
  annotatorUserIds: number[];
  qualityUserIds: Record<string, number[]>;
} {
  const annotatorUserIds: number[] = [];
  const qualityUserIds: Record<string, number[]> = {};
  for (const member of members) {
    if (member.memberRole === "ANNOTATOR") {
      annotatorUserIds.push(member.userId);
      continue;
    }
    // 层级缺失（null）或非法的质检成员无法归属到任何审核层级，直接跳过。
    if (
      member.qaLevel !== null &&
      Number.isSafeInteger(member.qaLevel) &&
      member.qaLevel > 0
    ) {
      const levelKey = String(member.qaLevel);
      qualityUserIds[levelKey] = [
        ...(qualityUserIds[levelKey] ?? []),
        member.userId,
      ];
    }
  }
  return { annotatorUserIds, qualityUserIds };
}

/**
 * v0.8 UI 设计稿的项目详情总览展示模型。
 * 按新版详情页六个卡片组织字段，属于前端展示结构而非后端协议；
 * 接入真实接口后由 API 层将后端响应转换为本结构，页面不感知协议字段。
 */
export interface ProjectDetailOverview {
  /** 基础配置卡片。 */
  basic: {
    projectName: string;
    sceneTypeName: string;
    projectTypeName: string;
    startDate: string;
    endDate: string;
    description: string;
  };
  /** 数据来源卡片。 */
  dataSource: {
    datasetName: string;
    sampleCount: number;
    batchSize: number;
  };
  /** 标签模版卡片。 */
  labelTemplate: { templateName: string; matchModelLabel: boolean };
  /** 质检方案卡片。 */
  qualityPlan: { planName: string };
  /** 团队成员卡片。 */
  members: { annotators: string[]; firstReviewers: string[] };
  /** 模型服务卡片。 */
  modelService: {
    modelPreLabelEnabled: boolean;
    saltSelfLearningEnabled: boolean;
    targetAccuracy: number;
    maxRounds: number;
  };
}

/**
 * 查询项目详情总览（UI 设计分支 mock，仅服务于 v0.8 新版项目详情二级页）。
 * 用途：后端总览接口尚未就绪，先返回设计稿写死的静态数据保证设计体验完整。
 * 参数：projectCode 项目业务编码；mock 阶段不参与取数，接入真实接口后按编码查询。
 * 返回：ProjectDetailOverview；接入真实接口时保持函数签名与返回结构不变，仅替换实现，
 * 并同步更新 detail/requirements.md 中的 mock 说明。
 */
export async function getProjectDetailOverviewApi(
  _projectCode: string,
): Promise<ProjectDetailOverview> {
  // 静态数据来自 v0.8 设计稿（医学影像项目示例）；异步返回以保持页面加载流程与真实接口一致。
  return {
    basic: {
      projectName: "医学影像项目",
      sceneTypeName: "医学影像",
      projectTypeName: "图像 / CT医学影像",
      startDate: "2026-09-01",
      endDate: "2026-10-08",
      description: "医学影像目标检测任务",
    },
    dataSource: {
      datasetName: "医学影像样本集",
      sampleCount: 1200,
      batchSize: 100,
    },
    labelTemplate: {
      templateName: "医学影像标签模版",
      matchModelLabel: true,
    },
    qualityPlan: { planName: "默认质检方案" },
    members: {
      annotators: ["林玥"],
      firstReviewers: ["张三"],
    },
    modelService: {
      modelPreLabelEnabled: true,
      saltSelfLearningEnabled: true,
      targetAccuracy: 90,
      maxRounds: 5,
    },
  };
}

/**
 * v0.8 UI 设计稿的项目类型选项业务模型（「项目类型」公共选择组件的候选数据）。
 * 与公共组件 DmProjectTypeSelector 的数据契约保持一致；API 层负责把
 * /annotation-designers 响应转换为本结构，页面与公共组件不感知协议字段。
 */
export interface ProjectTypeOption {
  /** 卡片 id（设计器 ID），选中后回传给页面。 */
  id: number;
  /** 类型编码（真实接口为设计器编码 designerCode），公共组件用于匹配展示图标。 */
  typeCode: string;
  /** 类型名称（设计器 dataType），如「2D图像」。 */
  typeName: string;
  /** 类型描述文案（设计器 designerDesc）。 */
  description: string;
  /** 设计器支持的输入数据类型编码集合（如 ["IMAGE_2D"]），供数据集候选按项目类型过滤。 */
  inputFormats: string[];
  /** 设计器状态：DISABLED 的卡片由组件置灰且不可选中（仍展示以提示类型存在但已停用）。 */
  status: "ENABLED" | "DISABLED";
}

/** 项目类型分类（组件内对应一个页签）及其选项卡片。 */
export interface ProjectTypeCategory {
  /** 分类编码；后端无独立分类编码，以分类名称（category）作为页签标识。 */
  categoryCode: string;
  /** 分类名称，如「图像」。 */
  categoryName: string;
  /** 分类下的选项卡片，按后端排序返回。 */
  options: ProjectTypeOption[];
}

/** 标注设计器（项目类型候选）的启用状态；仅启用设计器进入选择候选。 */
export type AnnotationDesignerStatus = "ENABLED" | "DISABLED" | "";

/** /annotation-designers 列表项的后端协议结构；仅声明前端候选使用的字段。 */
interface AnnotationDesignerDto {
  designerId: number;
  designerCode: string;
  /** 一级分类名称（如「图像」），后端无独立分类编码。 */
  category: string;
  /** 卡片标题，如「2D图像」。 */
  dataType: string;
  /** 设计器支持的输入格式编码，逗号分隔字符串（如 "IMAGE_2D,POINT_CLOUD"）。 */
  inputFormats: string;
  designerDesc: string | null;
  /** 设计器启用状态：DISABLED 的候选在前端置灰展示且不可选中。 */
  status: "ENABLED" | "DISABLED";
}

/**
 * 解析设计器输入格式字符串为编码数组：契约中为逗号分隔编码（如 "IMAGE_2D,POINT_CLOUD"），
 * 统一去除空白并过滤空项，结果作为数据集列表接口的 dataType 服务端过滤参数。
 */
function parseDesignerInputFormats(inputFormats: string): string[] {
  return inputFormats
    .split(",")
    .map((format) => format.trim())
    .filter(Boolean);
}

/**
 * 查询标注设计器列表并转换为项目类型候选（「项目类型」公共选择组件的数据源）。
 * 用途：v0.8 新建项目页基础配置等项目类型选择场景；分类按 category（一级分类）分组，
 *   dataType 作为卡片标题、designerDesc 作为描述、designerCode 供组件匹配图标，
 *   inputFormats 解析为编码数组供数据来源模块过滤数据集候选。
 * 参数：status 过滤设计器状态，默认不过滤（返回全部候选，停用项由组件置灰禁选）。
 * 返回：ProjectTypeCategory[]，分类与卡片均按后端返回顺序排列；空列表为合法空态。
 * 说明：响应中的 designerName/tools 等字段当前交互不使用，不进入返回模型；
 *   接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function getProjectTypeOptionsApi(
  status: AnnotationDesignerStatus = "",
): Promise<ProjectTypeCategory[]> {
  const response = await http.get<ApiResponse<AnnotationDesignerDto[]>>(
    "/annotation-designers",
    { params: { status }, redirectOnNotFound: false },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("components.projectTypeSelector.loadFailed"),
    );
  }
  // data 缺失兜底为空列表；结构不是数组则属于异常响应，不能伪装成空候选。
  const list = response.data.data ?? [];
  if (!Array.isArray(list))
    throw new Error(i18n.global.t("components.projectTypeSelector.loadFailed"));
  const seenIds = new Set<number>();
  for (const item of list) {
    // 逐项校验协议字段：非法记录不让其以空卡片形式混入候选。
    if (
      !item ||
      !Number.isSafeInteger(item.designerId) ||
      item.designerId <= 0 ||
      typeof item.designerCode !== "string" ||
      typeof item.category !== "string" ||
      !item.category ||
      typeof item.dataType !== "string" ||
      !item.dataType ||
      // 输入格式是数据来源模块过滤数据集的依据，字段缺失视为异常响应。
      typeof item.inputFormats !== "string" ||
      !(item.designerDesc === null || typeof item.designerDesc === "string") ||
      // 状态必须是明确的启用/停用两值，缺失或未知值不能默认按可用处理。
      (item.status !== "ENABLED" && item.status !== "DISABLED")
    ) {
      throw new Error(
        i18n.global.t("components.projectTypeSelector.loadFailed"),
      );
    }
    // 卡片 id 需在全部页签间唯一，重复 id 会破坏选中回显语义。
    if (seenIds.has(item.designerId))
      throw new Error(
        i18n.global.t("components.projectTypeSelector.loadFailed"),
      );
    seenIds.add(item.designerId);
  }
  // 按 category 分组并保持后端返回顺序；分类名同时作为页签标识。
  const categories: ProjectTypeCategory[] = [];
  const categoryIndex = new Map<string, ProjectTypeCategory>();
  for (const item of list) {
    let category = categoryIndex.get(item.category);
    if (!category) {
      category = {
        categoryCode: item.category,
        categoryName: item.category,
        options: [],
      };
      categoryIndex.set(item.category, category);
      categories.push(category);
    }
    category.options.push({
      id: item.designerId,
      typeCode: item.designerCode,
      typeName: item.dataType,
      description: item.designerDesc ?? "",
      inputFormats: parseDesignerInputFormats(item.inputFormats),
      status: item.status,
    });
  }
  return categories;
}

/** 场景类型候选项的前端业务模型（v0.8 新建项目页「场景类型」下拉）。 */
export interface SceneTypeOption {
  /** 场景类型编码，选中后作为表单值返回给页面。 */
  code: string;
  /** 场景类型展示名称（对应后端 description 字段）。 */
  name: string;
}

/** /projects/scene-types 列表项的后端协议结构；仅声明前端候选使用的字段。 */
interface SceneTypeDto {
  code: string;
  description: string;
}

/**
 * 查询场景类型候选列表并转换为前端选项模型。
 * 用途：v0.8 新建项目页基础配置的「场景类型」下拉候选；无请求参数，全量返回。
 * 返回：SceneTypeOption[]，按后端返回顺序排列；空列表为合法空态。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function getSceneTypeOptionsApi(): Promise<SceneTypeOption[]> {
  const response = await http.get<ApiResponse<SceneTypeDto[]>>(
    "/projects/scene-types",
    { redirectOnNotFound: false },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("projectManagement.create.sceneTypeLoadFailed"),
    );
  }
  // data 缺失兜底为空列表；结构不是数组则属于异常响应，不能伪装成空候选。
  const list = response.data.data ?? [];
  if (!Array.isArray(list))
    throw new Error(
      i18n.global.t("projectManagement.create.sceneTypeLoadFailed"),
    );
  const seenCodes = new Set<string>();
  for (const item of list) {
    // 逐项校验协议字段：编码或名称为空的记录混入候选会导致选中后无法回显。
    if (
      !item ||
      typeof item.code !== "string" ||
      !item.code ||
      typeof item.description !== "string" ||
      !item.description
    ) {
      throw new Error(
        i18n.global.t("projectManagement.create.sceneTypeLoadFailed"),
      );
    }
    // 编码需全局唯一，重复编码会破坏单选下拉的选中语义。
    if (seenCodes.has(item.code))
      throw new Error(
        i18n.global.t("projectManagement.create.sceneTypeLoadFailed"),
      );
    seenCodes.add(item.code);
  }
  return list.map((item) => ({ code: item.code, name: item.description }));
}

/** 校验 id 列表：非空且全部为有效整数成员 id。 */
function isValidIdList(ids: readonly number[] | undefined): ids is number[] {
  return (
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.every((id) => Number.isSafeInteger(id) && id > 0)
  );
}

/** 将已校验的页面草稿转换为创建请求体；结构缺失时拒绝而非断言类型。 */
function toCreateProjectRequestDto(
  input: CreateProjectInput,
): CreateProjectRequestDto {
  const [startTime, deadline] = input.dateRange;
  // 防御性收窄必填字段，拦截绕过页面校验的调用方；日期为 YYYY-MM-DD 可直接比较先后。
  if (
    !input.projectName.trim() ||
    !input.sceneCode ||
    !Number.isSafeInteger(input.annotationTypeId) ||
    !startTime ||
    !deadline ||
    startTime > deadline ||
    !Number.isSafeInteger(input.datasetId) ||
    !Number.isSafeInteger(input.batchSize) ||
    input.batchSize < 1 ||
    !Number.isSafeInteger(input.labelTemplateId) ||
    !Number.isSafeInteger(input.qualitySchemeId) ||
    !isValidIdList(input.annotatorUserIds) ||
    Object.keys(input.qualityUserIds).length === 0 ||
    Object.values(input.qualityUserIds).some((ids) => !isValidIdList(ids))
  ) {
    throw new Error(i18n.global.t("projectManagement.create.invalidForm"));
  }
  // 开启自迭代时配置项必填且需在控件限定的整数范围内；关闭时字段可为空且不发送。
  if (
    input.iterationEnabled &&
    (input.targetAccuracy === undefined ||
      !Number.isInteger(input.targetAccuracy) ||
      input.targetAccuracy < 1 ||
      input.targetAccuracy > 100 ||
      input.maxRounds === undefined ||
      !Number.isInteger(input.maxRounds) ||
      input.maxRounds < 1)
  ) {
    throw new Error(i18n.global.t("projectManagement.create.invalidForm"));
  }
  return {
    projectName: input.projectName.trim(),
    sceneCode: input.sceneCode,
    annotationTypeId: input.annotationTypeId,
    startTime,
    deadline,
    projectDesc: input.projectDesc,
    datasetId: input.datasetId,
    batchSize: input.batchSize,
    labelTemplateId: input.labelTemplateId,
    qualitySchemeId: input.qualitySchemeId,
    annotatorUserIds: [...input.annotatorUserIds],
    qualityUserIds: Object.fromEntries(
      Object.entries(input.qualityUserIds).map(([levelKey, ids]) => [
        levelKey,
        [...ids],
      ]),
    ),
    prelabelEnabled: input.prelabelEnabled,
    iterationEnabled: input.iterationEnabled,
    // 仅发送已填写的配置字段：开关关闭且未填写时提交空对象。
    iterationConfig: {
      ...(input.targetAccuracy !== undefined
        ? { targetAccuracy: input.targetAccuracy }
        : {}),
      ...(input.maxRounds !== undefined ? { maxRounds: input.maxRounds } : {}),
    },
  };
}

/** 创建项目（POST /projects）；仅业务码成功时认定创建完成，响应 data 结构暂未约定不做强校验。 */
export async function createProjectApi(
  input: CreateProjectInput,
): Promise<void> {
  const response = await http.post<ApiResponse<unknown>>(
    "/projects",
    toCreateProjectRequestDto(input),
    // 接口处于前后端联调期，404 不跳转前端 404 页；稳定后移除该配置。
    { redirectOnNotFound: false },
  );
  if (String(response.data?.code) !== "0")
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("projectManagement.feedback.createFailed"),
    );
}

/** v0.8 编辑项目输入；接口五个参数全部必填，未改动字段由调用方沿用详情原值。 */
export interface UpdateProjectInput {
  /** 起止日期 [开始, 截止]，格式 YYYY-MM-DD；API 层拆分为 startTime/deadline。 */
  dateRange: [string, string];
  projectDesc: string;
  annotatorUserIds: number[];
  /** 质检员分配；key 为质检层级 levelOrder。 */
  qualityUserIds: Record<string, number[]>;
}

/** /projects/{projectCode} 编辑请求体（后端 v0.8 契约）；仅 API 层内部使用。 */
interface UpdateProjectRequestDto {
  startTime: string;
  deadline: string;
  projectDesc: string;
  annotatorUserIds: number[];
  qualityUserIds: Record<string, number[]>;
}

/** 将编辑输入转换为请求体；结构缺失时拒绝而非断言类型。 */
function toUpdateProjectRequestDto(
  input: UpdateProjectInput,
): UpdateProjectRequestDto {
  const [startTime, deadline] = input.dateRange;
  // 防御性收窄：五个参数均必填，日期顺序与成员列表结构在 API 层兜底拦截。
  if (
    !startTime ||
    !deadline ||
    startTime > deadline ||
    !isValidIdList(input.annotatorUserIds) ||
    Object.keys(input.qualityUserIds).length === 0 ||
    Object.values(input.qualityUserIds).some((ids) => !isValidIdList(ids))
  ) {
    throw new Error(i18n.global.t("projectManagement.create.invalidForm"));
  }
  return {
    startTime,
    deadline,
    projectDesc: input.projectDesc,
    annotatorUserIds: [...input.annotatorUserIds],
    qualityUserIds: Object.fromEntries(
      Object.entries(input.qualityUserIds).map(([levelKey, ids]) => [
        levelKey,
        [...ids],
      ]),
    ),
  };
}

/**
 * 编辑项目（PUT /projects/{projectCode}）。
 * 用途：新建页编辑模式点击「确认」后提交可编辑字段（起止时间/描述/团队成员）；
 *   仅业务码成功时认定保存完成，响应 data 结构暂未约定不做强校验。
 */
export async function updateProjectApi(
  projectCode: string,
  input: UpdateProjectInput,
): Promise<void> {
  const response = await http.put<ApiResponse<unknown>>(
    `/projects/${encodeURIComponent(projectCode)}`,
    toUpdateProjectRequestDto(input),
    // 接口处于前后端联调期，404 不跳转前端 404 页；稳定后移除该配置。
    { redirectOnNotFound: false },
  );
  if (String(response.data?.code) !== "0")
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("projectManagement.feedback.updateFailed"),
    );
}

/** 查询项目模型自迭代轮次；接口无数据时返回空列表。 */
export async function getProjectIterationsApi(
  projectCode: string,
): Promise<ProjectIteration[]> {
  try {
    const response = await http.get<ApiResponse<ProjectIteration[]>>(
      `/projects/${projectCode}/iterations`,
    );
    if (
      String(response.data.code) === "0" &&
      Array.isArray(response.data.data)
    ) {
      return response.data.data;
    }
  } catch {
    /* 迭代接口异常时返回空列表，避免展示过期或伪造的静态数据。 */
  }
  return [];
}
