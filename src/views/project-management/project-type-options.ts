import type { Component } from "vue";
import {
  CloudOutlined,
  FileTextOutlined,
  InboxOutlined,
  PictureOutlined,
  RobotOutlined,
  VideoCameraOutlined,
} from "@ant-design/icons-vue";

export type ProjectTypeCategoryKey =
  | "image"
  | "point-cloud"
  | "text"
  | "large-model"
  | "audio-video"
  | "collection";

/** 项目、模型设计器与标签模版统一使用标签模版的分类图标。 */
export const PROJECT_TYPE_CATEGORY_ICONS: Record<
  ProjectTypeCategoryKey,
  Component
> = {
  image: PictureOutlined,
  "point-cloud": CloudOutlined,
  text: FileTextOutlined,
  "large-model": RobotOutlined,
  "audio-video": VideoCameraOutlined,
  collection: InboxOutlined,
};

export interface ProjectTypeOption {
  value: string;
  label: string;
  description: string;
}

export interface ProjectTypeCategory {
  value: ProjectTypeCategoryKey;
  label: string;
  mark: string;
  options: ProjectTypeOption[];
}

export const PROJECT_TYPE_CATEGORIES: ProjectTypeCategory[] = [
  {
    value: "image",
    label: "图像",
    mark: "▧",
    options: [
      {
        value: "image-2d",
        label: "2D图像",
        description: "支持图像分类、目标检测、语义分割与关键点标注",
      },
      {
        value: "image-sequence-2d",
        label: "2D图像连续帧",
        description: "支持连续帧图像的目标检测、分割与一致性标注",
      },
      {
        value: "video-object-tracking",
        label: "视频识别追踪",
        description: "支持视频目标检测与追踪，持续标注多帧目标轨迹",
      },
      {
        value: "image-cleaning",
        label: "图片数据清洗",
        description: "支持图像质量筛选与清洗，剔除无效和低质量数据",
      },
      {
        value: "sar",
        label: "合成孔径雷达(SAR)",
        description: "支持SAR雷达影像数据标注，识别地物与目标",
      },
      {
        value: "ct-medical-image",
        label: "CT医学影像",
        description: "支持医学DICOM影像的多层级数据连续标注",
      },
      {
        value: "embodied-ai",
        label: "具身智能",
        description: "支持操作片段、画面对象、整段语义及视频关键帧标注",
      },
    ],
  },
  {
    value: "point-cloud",
    label: "点云",
    mark: "◇",
    options: [
      {
        value: "point-cloud-3d",
        label: "3D点云",
        description: "支持三维点云目标检测与分割，标注空间目标信息",
      },
      {
        value: "point-cloud-3d-sequence",
        label: "3D点云连续帧",
        description: "支持连续帧点云检测与分割，保持跨帧标注一致性",
      },
      {
        value: "point-cloud-4d",
        label: "4D点云",
        description: "融合时间维度进行点云标注，支持目标识别与追踪",
      },
      {
        value: "point-cloud-large",
        label: "大点云",
        description: "支持亿级点云目标检测与精细分割，高效加载渲染",
      },
    ],
  },
  {
    value: "text",
    label: "文本",
    mark: "▤",
    options: [
      {
        value: "text-summary",
        label: "文本总结",
        description: "支持长文本摘要生成与校验，提炼文本关键信息",
      },
      {
        value: "text-multi-turn-dialogue",
        label: "多轮对话",
        description: "支持多轮对话结构化标注，识别角色与上下文关系",
      },
      {
        value: "text-rewrite",
        label: "文本改写",
        description: "支持文本同义改写与风格调整，优化内容表达方式",
      },
      {
        value: "text-mind-map",
        label: "文本思维导图",
        description: "支持文本结构梳理与层级标注，生成文本思维导图",
      },
      {
        value: "text-entity-recognition",
        label: "文本实体识别",
        description: "支持文本中多类型实体识别，抽取并标注关键信息",
      },
      {
        value: "text-parsing",
        label: "文本解析",
        description: "支持文本解析与信息提取，生成结构化标注结果",
      },
      {
        value: "text-qa-pair",
        label: "文本问答对",
        description: "支持问答数据配对与编辑，校验问题和答案的质量",
      },
      {
        value: "text-answer-selection",
        label: "优质答案选择",
        description: "支持候选答案质量评估，通过人工筛选或排序择优",
      },
    ],
  },
  {
    value: "large-model",
    label: "大模型",
    mark: "✣",
    options: [
      {
        value: "large-model-table",
        label: "多维表格",
        description: "支持多维表格结构化标注，校验字段与层级关系",
      },
      {
        value: "large-model-evaluation",
        label: "大模型评测",
        description: "支持准确性、合规性与逻辑性评测，评估模型效果",
      },
    ],
  },
  {
    value: "audio-video",
    label: "音视频",
    mark: "◫",
    options: [
      {
        value: "audio-transcription",
        label: "语音转录",
        description: "支持语音内容转写与语义标注，构建语音文本语料",
      },
      {
        value: "audio-segmentation",
        label: "语音切分",
        description: "支持语义、说话人与时间切分语音，标注片段信息",
      },
      {
        value: "audio-dual-channel-segmentation",
        label: "双声道语音切分",
        description: "支持双声道分离与说话人区分，精准切分语音片段",
      },
      {
        value: "video-annotation",
        label: "视频标注",
        description: "支持视频内容、事件与属性标注，记录关键场景",
      },
      {
        value: "video-segmentation",
        label: "视频切分",
        description: "支持按时间、内容或事件切分视频，整理素材片段",
      },
    ],
  },
  {
    value: "collection",
    label: "数据采集",
    mark: "◎",
    options: [
      {
        value: "agent-tracker",
        label: "Agent Tracker",
        description: "支持Agent多步骤行为数据采集，记录轨迹",
      },
      {
        value: "image-collection",
        label: "图片采集",
        description: "支持多场景定制化图片采集，按规范完成质量校验",
      },
      {
        value: "audio-collection",
        label: "语音采集",
        description: "支持多场景语音采集与质量筛查，构建高质量语料",
      },
    ],
  },
];
