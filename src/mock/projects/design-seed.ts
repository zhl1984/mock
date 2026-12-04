import type { ProjectListItem } from "@/api/project";
import type { ProjectDetailDisplay } from "@/views/project-management/types";

export const LANE_LINE_PROJECT_CODE = "PJ202611210001";
export const LANE_LINE_SAMPLE_TOTAL = 20;

// 单批次的点云样例，与设计器内的 20 个单帧样本对应。
export const laneLineProjectDesignSeed: ProjectDetailDisplay = {
  projectId: 9020261121,
  projectCode: LANE_LINE_PROJECT_CODE,
  projectName: "车道线标注项目",
  projectDesc: "道路点云车道线标注",
  projectType: "point-cloud-3d",
  deadline: "2026-11-30",
  annotationTypeId: 2,
  sceneId: 2,
  sceneName: "自动驾驶",
  ownerUserId: 1001,
  ownerUserName: "本地设计管理员",
  datasetId: 9020261121,
  datasetName: "车道线点云样本集",
  dataType: "POINT_CLOUD",
  batchSize: LANE_LINE_SAMPLE_TOTAL,
  dataCount: LANE_LINE_SAMPLE_TOTAL,
  projectStatus: "RUNNING",
  iterationEnabled: false,
  iterationConfig: null,
  annotatorUserIds: [1001],
};

export const MEDICAL_PROJECT_CODE = "PJ202610210001";
/** 去模板化开放词表具身多视角演示项目编码，与 9008 SOP 项目独立并行。 */
export const EMBODIED_OPEN_PROJECT_CODE = "PJLOCAL9012";

/** 独立医疗样例与道路项目隔离，完整配置用于编辑页及任务入口回显。 */
export const medicalProjectDesignSeed: ProjectDetailDisplay = {
  projectId: 9009,
  projectCode: MEDICAL_PROJECT_CODE,
  projectName: "医学影像项目",
  projectDesc: "胸部CT医学影像标注",
  projectType: "ct-medical-image",
  annotationTypeId: 1,
  projectStatus: "RUNNING",
  startDate: "2026-10-01",
  deadline: "2026-11-30",
  dataCount: 380,
  batchSize: 20,
  sceneId: 1,
  sceneName: "医学影像",
  ownerUserId: 1001,
  datasetId: 1,
  datasetName: "医学影像样本集",
  dataType: "IMAGE",
  labelTemplate: { name: "医学影像标签模板", modelMatch: "no" },
  qualityPlan: { name: "默认质检方案", levelCount: 1 },
  annotatorUserIds: [1001],
  qualityUserIds: { first: [1002] },
  memberNames: { "1001": "林玥", "1002": "韩真" },
  preAnnotationEnabled: false,
  iterationEnabled: false,
  iterationConfig: null,
};

/** 随项目分发具身智能样例，沿用已验证的项目、任务及样本编号。 */
export const embodiedProjectDesignSeed: ProjectDetailDisplay = {
  projectName: "测试具身智能",
  projectDesc: "",
  projectType: "video-object-tracking",
  startDate: "2026-10-19",
  deadline: "2026-11-30",
  annotationTypeId: 1,
  sceneId: 0,
  sceneName: "具身智能",
  ownerUserId: -1,
  datasetId: 1001,
  dataType: "IMAGE",
  batchSize: 100,
  dataCount: 1200,
  annotatorUserIds: [1001],
  qualityUserIds: {
    first: [1001],
  },
  memberNames: {
    "1001": "林玥",
  },
  preAnnotationEnabled: false,
  iterationEnabled: false,
  iterationConfig: null,
  datasetName: "本地设计样本集",
  labelTemplate: {
    id: "0008",
    name: "具身智能标签模板（测试）",
    modelMatch: "no",
  },
  qualityPlan: {
    name: "默认质检方案",
    levelCount: 1,
  },
  projectId: 9008,
  projectCode: "PJLOCAL9008",
  projectStatus: "PROCESSING",
};

/** 开放词表具身多视角 + 机械臂夹爪 + 标配手/物 2D 框一期演示项目，不绑定闭合标签模板。 */
export const embodiedOpenProjectDesignSeed: ProjectDetailDisplay = {
  projectName: "具身智能多视角开放标注",
  projectDesc:
    "去模板化开放词表动作分段、Ego4D/双臂多视角协同、机械臂夹爪信号与工作台标配手/物 2D 框标注演示。",
  projectType: "video-object-tracking",
  embodiedMode: "open-vocabulary",
  startDate: "2026-12-02",
  deadline: "2027-01-15",
  annotationTypeId: 1,
  sceneId: 0,
  sceneName: "具身智能",
  ownerUserId: -1,
  datasetId: 1002,
  dataType: "IMAGE",
  batchSize: 50,
  dataCount: 600,
  annotatorUserIds: [1001],
  qualityUserIds: {
    first: [1001],
  },
  memberNames: {
    "1001": "林玥",
  },
  preAnnotationEnabled: true,
  iterationEnabled: false,
  iterationConfig: null,
  datasetName: "Ego4D & 双臂遥操作多视角样本集",
  qualityPlan: {
    name: "默认质检方案",
    levelCount: 1,
  },
  projectId: 9012,
  projectCode: EMBODIED_OPEN_PROJECT_CODE,
  projectStatus: "RUNNING",
};

/**
 * 首次访问项目管理的设计种子，来自原页面样例。
 * 编号与 project-detail-mock 中的历史详情保持对应。
 * 六类数据同时覆盖运行、处理中、完成及异常状态。
 * 仅无存储记录时使用；删除后的空集合不重新加载这些样例。
 */
export const projectDesignSeeds: ProjectListItem[] = [
  embodiedOpenProjectDesignSeed,
  embodiedProjectDesignSeed,
  medicalProjectDesignSeed,
  {
    // 道路2D项目覆盖启用 SALT 的进行中项目，沿用原项目标识。
    projectId: 9001,
    projectCode: "PJ202609230001",
    projectName: "道路2D项目",
    projectDesc: "城市道路2D图片标注",
    annotationTypeId: 1,
    deadline: "2026-10-08",
    dataCount: 1200,
    batchSize: 100,
    projectStatus: "RUNNING",
    iterationEnabled: true,
  },
  {
    // 点云项目覆盖数据处理中状态。
    projectId: 9002,
    projectCode: "PJ202609230002",
    projectName: "城市点云项目",
    projectDesc: "城市道路三维点云标注",
    annotationTypeId: 2,
    deadline: "2026-10-12",
    dataCount: 860,
    batchSize: 100,
    projectStatus: "PROCESSING",
    iterationEnabled: false,
  },
  {
    // 文本项目用于长列表与批量样本展示。
    projectId: 9003,
    projectCode: "PJ202609230003",
    projectName: "客服文本项目",
    projectDesc: "客服对话文本处理任务",
    annotationTypeId: 3,
    deadline: "2026-10-15",
    dataCount: 2400,
    batchSize: 200,
    projectStatus: "RUNNING",
    iterationEnabled: false,
  },
  {
    // 大模型评测覆盖已完成项目的查看入口。
    projectId: 9004,
    projectCode: "PJ202609230004",
    projectName: "大模型评测项目",
    projectDesc: "大模型回答质量评测",
    annotationTypeId: 4,
    deadline: "2026-09-18",
    dataCount: 520,
    batchSize: 100,
    projectStatus: "COMPLETED",
    iterationEnabled: false,
  },
  {
    // 音视频类型保留独立的历史样本数量。
    projectId: 9005,
    projectCode: "PJ202609230005",
    projectName: "视频分析项目",
    projectDesc: "视频内容识别与切分任务",
    annotationTypeId: 5,
    deadline: "2026-10-18",
    dataCount: 760,
    batchSize: 100,
    projectStatus: "RUNNING",
    iterationEnabled: false,
  },
  {
    // 数据采集类型与标注项目使用相同列表契约。
    projectId: 9006,
    projectCode: "PJ202609230006",
    projectName: "图片采集项目",
    projectDesc: "图片数据采集与质量校验",
    annotationTypeId: 6,
    deadline: "2026-09-21",
    dataCount: 430,
    batchSize: 100,
    projectStatus: "COMPLETED",
    iterationEnabled: false,
  },
  {
    // 异常样例同时用于验证 SALT 入口与异常状态筛选。
    projectId: 9007,
    projectCode: "PJ202609230007",
    projectName: "智能问答项目",
    projectDesc: "智能问答数据准备任务",
    annotationTypeId: 7,
    deadline: "2026-10-22",
    dataCount: 680,
    batchSize: 100,
    projectStatus: "FAILED",
    iterationEnabled: true,
  },
  laneLineProjectDesignSeed,
];
