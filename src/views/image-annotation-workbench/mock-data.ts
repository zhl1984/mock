import type {
  AnnotationSample,
  ImageAnnotationComment,
  ImageAnnotationResult,
} from "./types";

/** 时间轴原型帧数；实际加载范围由异步帧资源Mock完成事件决定。 */
export const IMAGE_ANNOTATION_TIMELINE = {
  totalFrames: 16,
};

/** 为工作台原型提供可切换的样本名称。 */
export const IMAGE_ANNOTATION_SAMPLES: AnnotationSample[] = [
  { id: "sample-1", name: "样本 1" },
  { id: "sample-2", name: "样本 2" },
  { id: "sample-3", name: "样本 3" },
  { id: "sample-4", name: "样本 4" },
  { id: "sample-5", name: "样本 5" },
];

/** 返回新数组，避免撤回操作意外修改初始展示数据。 */
export function createInitialImageAnnotationResults(): ImageAnnotationResult[] {
  return [
    {
      id: "result-1",
      label: "车辆",
      order: 1,
      x: 22,
      y: 42,
      width: 18,
      height: 15,
      visible: true,
      isAiSuggestion: true,
    },
    {
      id: "result-2",
      label: "车辆",
      order: 2,
      x: 57,
      y: 35,
      width: 20,
      height: 18,
      visible: true,
      isAiSuggestion: true,
    },
    {
      id: "result-3",
      label: "行人",
      order: 1,
      x: 76,
      y: 57,
      width: 6,
      height: 15,
      visible: true,
      isAiSuggestion: true,
    },
    {
      id: "global-weather",
      label: "天气",
      order: 1,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      visible: true,
      isAiSuggestion: false,
      isGlobalTag: true,
      labelName: "天气",
    },
    {
      id: "global-event",
      label: "事件",
      order: 2,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      visible: true,
      isAiSuggestion: false,
      isGlobalTag: true,
      labelName: "事件",
    },
  ];
}

/** 为批注页签提供与参考界面一致的静态问题数据。 */
export function createInitialImageAnnotationComments(): ImageAnnotationComment[] {
  return [
    {
      id: "comment-1",
      order: 1,
      labelName: "车辆1",
      reason: "错误描述XXX",
      type: "must-fix",
    },
    {
      id: "comment-2",
      order: 2,
      labelName: "车辆2",
      reason: "错误描述XXX",
      type: "suggestion",
    },
  ];
}
