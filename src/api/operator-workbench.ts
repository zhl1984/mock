export type QualityReminder = {
  id: string;
  time: string;
  inspector: string;
  project: string;
  task: string;
  sample: string;
};

// 质检驳回动态使用稳定 Mock 数据，id 对应后续质检任务详情接口。
export const WORKBENCH_QUALITY_REMINDERS: QualityReminder[] = [
  {
    id: "quality-task-1",
    time: "12 分钟前",
    inspector: "张莉",
    project: "医学影像项目",
    task: "影像目标检测任务",
    sample: "样本 IMG-20260924-0018",
  },
  {
    id: "quality-task-2",
    time: "38 分钟前",
    inspector: "李明",
    project: "城市点云项目",
    task: "道路点云标注任务",
    sample: "样本 PC-20260924-0086",
  },
  {
    id: "quality-task-3",
    time: "1 小时前",
    inspector: "王芳",
    project: "客服文本项目",
    task: "多轮对话标注任务",
    sample: "样本 TXT-20260924-0126",
  },
  {
    id: "quality-task-4",
    time: "2 小时前",
    inspector: "赵强",
    project: "医学影像项目",
    task: "影像目标检测任务",
    sample: "样本 IMG-20260924-0197",
  },
  {
    id: "quality-task-5",
    time: "3 小时前",
    inspector: "陈璐",
    project: "客服文本项目",
    task: "意图分类标注任务",
    sample: "样本 TXT-20260924-0182",
  },
  {
    id: "quality-task-6",
    time: "昨天",
    inspector: "张莉",
    project: "城市点云项目",
    task: "道路点云标注任务",
    sample: "样本 PC-20260923-0064",
  },
  {
    id: "quality-task-7",
    time: "昨天",
    inspector: "李明",
    project: "医学影像项目",
    task: "影像目标检测任务",
    sample: "样本 IMG-20260923-0144",
  },
  {
    id: "quality-task-8",
    time: "2 天前",
    inspector: "王芳",
    project: "客服文本项目",
    task: "多轮对话标注任务",
    sample: "样本 TXT-20260922-0091",
  },
];
