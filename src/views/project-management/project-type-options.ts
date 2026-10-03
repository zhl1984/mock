export type ProjectTypeCategoryKey =
  | "image"
  | "point-cloud"
  | "text"
  | "large-model"
  | "audio-video"
  | "collection";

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
        description: "支持分类、目标检测、语义分割、关键点标注，适配模型训练",
      },
      {
        value: "image-sequence-2d",
        label: "2D图像连续帧",
        description: "支持逐帧目标检测、分割与一致性标注，常用于连续图像场景",
      },
      {
        value: "image-2d-v2",
        label: "2D图像v2",
        description:
          "支持矩形框、立体框、多边形、线段、点等标注，支持 OCR 识别",
      },
      {
        value: "image-sequence-2d-v2",
        label: "2D图像连续帧V2",
        description:
          "支持矩形框、立体框、多边形、线段、点等标注，满足逐帧标注需求",
      },
      {
        value: "video-object-tracking",
        label: "视频识别追踪",
        description: "适用视频数据的目标检测与追踪，支持目标在多帧中的持续标注",
      },
      {
        value: "image-cleaning",
        label: "图片数据清洗",
        description:
          "适用图像数据的质量筛选与清洗处理，支持无效数据剔除、质量判定",
      },
      {
        value: "sar",
        label: "合成孔径雷达(SAR)",
        description:
          "适用于 SAR 雷达影像数据的目标标注，支持复杂地物与目标的标注",
      },
      {
        value: "ct-medical-image",
        label: "CT医学影像",
        description: "适用医学DICOM文件标注，支持医学样本多层级数据连续标注",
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
        description:
          "适用于 3D 点云数据的目标检测与分割标注，支持三维空间标注能力",
      },
      {
        value: "point-cloud-3d-sequence",
        label: "3D点云连续帧",
        description: "适用于连续帧 3D 点云数据的目标检测与分割，保持多帧一致性",
      },
      {
        value: "point-cloud-4d",
        label: "4D点云",
        description:
          "适用融合时间维度的高阶点云数据标注，支持目标识别与时空建模",
      },
      {
        value: "point-cloud-large",
        label: "大点云",
        description: "适用亿级点云数据的目标检测与精细分割，流畅加载、高效渲染",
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
        description: "长文本内容的摘要标注任务，支持人工生成或校验文本摘要结果",
      },
      {
        value: "text-multi-turn-dialogue",
        label: "多轮对话",
        description:
          "对话类数据的多轮结构化标注，支持对话关系、角色与上下文标注",
      },
      {
        value: "text-rewrite",
        label: "文本改写",
        description: "文本重写与表达变换任务，支持同义改写、风格调整等标注需求",
      },
      {
        value: "text-mind-map",
        label: "文本思维导图",
        description:
          "文本结构梳理与层级关系标注，将文本转化为思维导图或结构化结果",
      },
      {
        value: "text-entity-recognition",
        label: "文本实体识别",
        description: "适用于文本中实体信息的抽取与标注，支持多类型实体识别",
      },
      {
        value: "text-parsing",
        label: "文本解析",
        description: "适用文本结构化解析任务，将非结构化文本转化为结构化结果",
      },
      {
        value: "text-qa-pair",
        label: "文本问答对",
        description:
          "适用问答数据构建任务，支持问题与答案的配对、编辑与质量校验",
      },
      {
        value: "text-answer-selection",
        label: "优质答案选择",
        description:
          "适用多候选答案的筛选评估场景，支持人工选择或排序高质量答案",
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
        description:
          "复杂表格的结构化标注与校验，支持多维字段、层级关系与语义对齐",
      },
      {
        value: "large-model-evaluation",
        label: "大模型评测",
        description: "支持准确性、合规性、逻辑性多维度评测标注，评估大模型效果",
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
        description:
          "适用于语音数据的内容转写与整体语义标注任务，满足语音类分析",
      },
      {
        value: "audio-segmentation",
        label: "语音切分",
        description: "支持按语义、说话人、时间维度切分标注，适配语音语料加工",
      },
      {
        value: "audio-dual-channel-segmentation",
        label: "双声道语音切分",
        description: "支持声道分离、说话人区分、片段精准切分，适配双轨音频处理",
      },
      {
        value: "video-annotation",
        label: "视频标注",
        description: "适用于视频数据的内容标注任务，支持事件与属性标注",
      },
      {
        value: "video-segmentation",
        label: "视频切分",
        description: "支持按时间、内容或事件维度切分视频片段，适配视频素材加工",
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
        description:
          "适用于Agent行为数据的采集与记录，支持多步骤与行为轨迹采集",
      },
      {
        value: "image-collection",
        label: "图片采集",
        description: "支持多场景定制化图片采集与质量校验，可按需制定规范",
      },
      {
        value: "audio-collection",
        label: "语音采集",
        description: "支持多场景语音采集与质量筛查，适配语料构建",
      },
    ],
  },
];
