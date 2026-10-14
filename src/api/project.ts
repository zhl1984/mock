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

/**
 * v0.8 UI 设计稿的项目类型选项业务模型（「项目类型」公共选择组件的候选数据）。
 * 与公共组件 DmProjectTypeSelector 的数据契约保持一致；接入真实接口后由 API 层
 * 将后端分类树响应转换为本结构，页面与公共组件不感知协议字段。
 */
export interface ProjectTypeOption {
  /** 卡片 id，选中后回传给页面。 */
  id: number;
  /** 类型编码（如 IMAGE_2D），公共组件用于匹配展示图标。 */
  typeCode: string;
  /** 类型名称，如「2D图像」。 */
  typeName: string;
  /** 类型描述文案。 */
  description: string;
}

/** 项目类型分类（组件内对应一个页签）及其选项卡片。 */
export interface ProjectTypeCategory {
  /** 分类编码，如 IMAGE。 */
  categoryCode: string;
  /** 分类名称，如「图像」。 */
  categoryName: string;
  /** 分类下的选项卡片，按后端排序返回。 */
  options: ProjectTypeOption[];
}

/**
 * 查询项目类型选项列表（UI 设计分支 mock，仅服务于 v0.8 新建项目页基础配置模块）。
 * 用途：后端项目类型接口尚未就绪，先按后端提供的全量数据结构返回静态候选，保证设计体验完整。
 * 参数：无。
 * 返回：ProjectTypeCategory[]，六个分类页签及其选项卡片；接入真实接口时保持函数签名
 * 与返回结构不变，仅替换实现，并同步更新 create/requirements.md 中的 mock 说明。
 * 说明：后端候选中的 status/designerId 字段当前交互不使用（产品确认全部卡片可选），
 * 不进入返回模型；后续若需按状态限制可选性，由本 API 层转换补充并更新组件需求文档。
 */
export async function getProjectTypeOptionsApi(): Promise<
  ProjectTypeCategory[]
> {
  // 静态数据来自后端提供的项目类型全量结构（2026-10）；异步返回以保持加载流程与真实接口一致。
  return [
    {
      categoryCode: "IMAGE",
      categoryName: "图像",
      options: [
        {
          id: 1,
          typeCode: "IMAGE_2D",
          typeName: "2D图像",
          description: "支持分类、目标检测、语义分割、关键点标注，适配模型训练",
        },
        {
          id: 2,
          typeCode: "IMAGE_2D_SEQUENCE",
          typeName: "2D图像连续帧",
          description: "支持逐帧目标检测、分割与一致性标注，常用于连续图像场景",
        },
        {
          id: 3,
          typeCode: "IMAGE_VIDEO_TRACKING",
          typeName: "视频识别追踪",
          description:
            "适用视频数据的目标检测与追踪，支持目标在多帧中的持续标注",
        },
        {
          id: 4,
          typeCode: "IMAGE_CLEANING",
          typeName: "图片数据清洗",
          description:
            "适用图像数据的质量筛选与清洗处理，支持无效数据剔除、质量判定",
        },
        {
          id: 5,
          typeCode: "IMAGE_SAR",
          typeName: "合成孔径雷达(SAR)",
          description:
            "适用于SAR雷达影像数据的目标标注，支持复杂地物与目标的标注",
        },
        {
          id: 6,
          typeCode: "IMAGE_CT",
          typeName: "CT医学影像",
          description: "适用医学DICOM文件标注，支持医学样本多层级数据连续标注",
        },
      ],
    },
    {
      categoryCode: "POINT_CLOUD",
      categoryName: "点云",
      options: [
        {
          id: 7,
          typeCode: "POINT_CLOUD_3D",
          typeName: "3D点云",
          description:
            "适用于3D点云数据的目标检测与分割标注，支持三维空间标注能力",
        },
        {
          id: 8,
          typeCode: "POINT_CLOUD_3D_SEQUENCE",
          typeName: "3D点云连续帧",
          description: "适用于连续帧3D点云数据的目标检测与分割，保持多帧一致性",
        },
        {
          id: 9,
          typeCode: "POINT_CLOUD_4D",
          typeName: "4D点云",
          description:
            "适用融合时间维度的高阶点云数据标注，支持目标识别与时空建模",
        },
        {
          id: 10,
          typeCode: "POINT_CLOUD_LARGE",
          typeName: "大点云",
          description:
            "适用亿级点云数据的目标检测与精细分割，流畅加载、高效渲染",
        },
      ],
    },
    {
      categoryCode: "TEXT",
      categoryName: "文本",
      options: [
        {
          id: 11,
          typeCode: "TEXT_SUMMARIZATION",
          typeName: "文本总结",
          description:
            "长文本内容的摘要标注任务，支持人工生成或校验文本摘要结果",
        },
        {
          id: 12,
          typeCode: "TEXT_MULTI_TURN_DIALOGUE",
          typeName: "多轮对话",
          description:
            "对话类数据的多轮结构化标注，支持对话关系、角色与上下文标注",
        },
        {
          id: 13,
          typeCode: "TEXT_REWRITING",
          typeName: "文本改写",
          description:
            "文本重写与表达变换任务，支持同义改写、风格调整等标注需求",
        },
        {
          id: 14,
          typeCode: "TEXT_MIND_MAP",
          typeName: "文本思维导图",
          description:
            "文本结构梳理与层级关系标注，将文本转化为思维导图或结构化结果",
        },
        {
          id: 15,
          typeCode: "TEXT_ENTITY_RECOGNITION",
          typeName: "文本实体识别",
          description: "适用于文本中实体信息的抽取与标注，支持多类型实体识别",
        },
        {
          id: 16,
          typeCode: "TEXT_PARSING",
          typeName: "文本解析",
          description: "适用文本结构化解析任务，将非结构化文本转化为结构化结果",
        },
        {
          id: 17,
          typeCode: "TEXT_QA_PAIR",
          typeName: "文本问答对",
          description:
            "适用问答数据构建任务，支持问题与答案的配对、编辑与质量校验",
        },
        {
          id: 18,
          typeCode: "TEXT_ANSWER_SELECTION",
          typeName: "优质答案选择",
          description:
            "适用多候选答案的筛选评估场景，支持人工选择或排序高质量答案",
        },
      ],
    },
    {
      categoryCode: "LLM",
      categoryName: "大模型",
      options: [
        {
          id: 19,
          typeCode: "LLM_MULTIDIMENSIONAL_TABLE",
          typeName: "多维表格",
          description:
            "复杂表格的结构化标注与校验，支持多维字段、层级关系与语义对齐",
        },
        {
          id: 20,
          typeCode: "LLM_EVALUATION",
          typeName: "大模型评测",
          description:
            "支持准确性、合规性、逻辑性多维度评测标注，评估大模型效果",
        },
      ],
    },
    {
      categoryCode: "AUDIO_VIDEO",
      categoryName: "音视频",
      options: [
        {
          id: 21,
          typeCode: "AUDIO_TRANSCRIPTION",
          typeName: "语音转录",
          description:
            "适用于语音数据的内容转写与整体语义标注任务，满足语音类分析",
        },
        {
          id: 22,
          typeCode: "AUDIO_SEGMENTATION",
          typeName: "语音切分",
          description: "支持按语义、说话人、时间维度切分标注，适配语音语料加工",
        },
        {
          id: 23,
          typeCode: "AUDIO_STEREO_SEGMENTATION",
          typeName: "双声道语音切分",
          description:
            "支持声道分离、说话人区分、片段精准切分，适配双轨音频处理",
        },
        {
          id: 24,
          typeCode: "VIDEO_ANNOTATION",
          typeName: "视频标注",
          description: "适用于视频数据的内容标注任务，支持事件与属性标注",
        },
        {
          id: 25,
          typeCode: "VIDEO_SEGMENTATION",
          typeName: "视频切分",
          description:
            "支持按时间、内容或事件维度切分视频片段，适配视频素材加工",
        },
      ],
    },
    {
      categoryCode: "DATA_COLLECTION",
      categoryName: "数据采集",
      options: [
        {
          id: 26,
          typeCode: "COLLECTION_AGENT_TRACKER",
          typeName: "Agent Tracker",
          description:
            "适用于Agent行为数据的采集与记录，支持多步骤与行为轨迹采集",
        },
        {
          id: 27,
          typeCode: "COLLECTION_IMAGE",
          typeName: "图片采集",
          description: "支持多场景定制化图片采集与质量校验，可按需制定规范",
        },
        {
          id: 28,
          typeCode: "COLLECTION_AUDIO",
          typeName: "语音采集",
          description: "支持多场景语音采集与质量筛查，适配语料构建",
        },
      ],
    },
  ];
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
