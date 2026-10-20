import type { ProjectListItem } from "@/api/project";
import type { ProjectDetailDisplay } from "@/views/project-management/types";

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
    name: "机动车标签模版",
    modelMatch: "yes",
  },
  qualityPlan: {
    name: "默认质检方案",
    levelCount: 1,
  },
  projectId: 9008,
  projectCode: "PJLOCAL9008",
  projectStatus: "PROCESSING",
};

/**
 * 首次访问项目管理的设计种子，来自原页面样例。
 * 编号与 project-detail-mock 中的历史详情保持对应。
 * 六类数据同时覆盖运行、处理中、完成及异常状态。
 * 仅无存储记录时使用；删除后的空集合不重新加载这些样例。
 */
export const projectDesignSeeds: ProjectListItem[] = [
  embodiedProjectDesignSeed,
  {
    // 医学影像覆盖启用 SALT 的进行中项目。
    projectId: 9001,
    projectCode: "PJ202609230001",
    projectName: "医学影像项目",
    projectDesc: "医学影像目标检测任务",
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
];
