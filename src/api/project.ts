import http, { getHttpResponseMessage } from "./http";
import { i18n } from "@/locales";

export type ProjectStatus = "PROCESSING" | "RUNNING" | "COMPLETED" | "FAILED";
export interface ProjectListItem {
  projectId: number;
  projectCode: string;
  projectName: string;
  deadline: string;
  dataCount: number;
  batchSize: number;
  projectStatus: ProjectStatus;
  iterationEnabled: boolean;
}
export interface ProjectListQuery {
  ascSort?: boolean;
  keyword?: string;
  status?: ProjectStatus;
  iterationEnabled?: boolean;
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
  total: number;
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
export interface CreateProjectParams {
  projectName: string;
  projectDesc: string;
  ownerUserId: number;
  deadline: string;
  annotationTypeId: number;
  sceneId: number;
  datasetId: number;
  dataType: string;
  batchSize: number;
  annotatorUserIds: number[];
  qualityUserIds: Record<string, number[]>;
  iterationEnabled: boolean;
  /** 关闭迭代时允许保留未填写的配置，开启时由创建表单校验完整参数。 */
  iterationConfig: Partial<ProjectIterationConfig>;
}
export interface ProjectDetail extends ProjectListItem {
  projectDesc: string;
  ownerUserId: number;
  ownerUserName?: string;
  annotationTypeId: number;
  sceneId: number;
  sceneName?: string;
  datasetId: number;
  dataType: string;
  errorMessage?: string | null;
  iterationConfig?: ProjectIterationConfig | null;
  annotatorUserIds?: number[];
  qualityUserIds?: Record<string, number[]>;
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
    params: query,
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
 * v0.8 UI 设计稿的项目任务页顶部基本信息展示模型。
 * 仅覆盖项目任务页基本信息卡的字段，属于前端展示结构而非后端协议；
 * 接入真实接口后由 API 层转换为本结构。
 */
export interface ProjectTaskOverview {
  projectName: string;
  /** 项目状态，复用项目列表状态枚举（PROCESSING/RUNNING/COMPLETED/FAILED）。 */
  status: ProjectStatus;
  /** 标注类型名称，如「图像」。 */
  annotationTypeName: string;
  /** 项目负责人姓名；为空表示尚未指派，页面统一展示「未分配」。 */
  ownerName: string | null;
  /** 截止日期，格式 YYYY-MM-DD。 */
  deadlineAt: string;
  description: string;
}

/**
 * 查询项目任务页基本信息（UI 设计分支 mock，仅服务于 v0.8 项目任务二级页）。
 * 用途：后端任务总览接口尚未就绪，先返回设计稿写死的静态数据保证设计体验完整；
 * 页面下方任务列表走真实标注任务列表接口，不依赖本 mock。
 * 参数：projectCode 项目业务编码；mock 阶段不参与取数，接入真实接口后按编码查询。
 * 返回：ProjectTaskOverview；接入真实接口时保持函数签名与返回结构不变，仅替换实现。
 */
export async function getProjectTaskOverviewApi(
  _projectCode: string,
): Promise<ProjectTaskOverview> {
  // 静态数据来自 v0.8 设计稿（医学影像项目示例）；负责人未指派展示「未分配」。
  return {
    projectName: "医学影像项目",
    status: "RUNNING",
    annotationTypeName: "图像",
    ownerName: null,
    deadlineAt: "2026-10-08",
    description: "医学影像目标检测任务",
  };
}

/** 以已校验配置创建项目；仅业务码成功且返回 true 时认定创建完成。 */
export async function createProjectApi(
  params: CreateProjectParams,
): Promise<boolean> {
  const response = await http.post<ApiResponse<boolean>>("/projects", params);
  if (String(response.data?.code) !== "0")
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("projectManagement.feedback.createFailed"),
    );
  return response.data.data === true;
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
