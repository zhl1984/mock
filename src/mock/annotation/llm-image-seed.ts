import type {
  ImageAnnotationComment,
  ImageAnnotationResult,
} from "@/views/llm-image-annotation-workbench/types";
import {
  createDefaultEnvironmentAttributes,
  createDefaultRoadAttributes,
} from "@/views/llm-image-annotation-workbench/annotationAttributes";

/** 时间轴原型帧数；实际加载范围由异步帧资源Mock完成事件决定。 */
export const IMAGE_ANNOTATION_TIMELINE = {
  totalFrames: 16,
};

/** 顶部样本与帧资源 API 共用固定清单，避免切换名称与底图不一致。 */
export { IMAGE_ANNOTATION_SAMPLES } from "@/api/image-annotation-samples";

/** 返回新数组，避免撤回操作意外修改初始展示数据。 */
export function createInitialImageAnnotationResults(): ImageAnnotationResult[] {
  return [
    {
      id: "global-weather",
      label: "环境",
      order: 1,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      visible: true,
      isAiSuggestion: false,
      isGlobalTag: true,
      labelName: "环境",
      ...createDefaultEnvironmentAttributes(),
    },
    {
      id: "global-event",
      label: "道路",
      order: 2,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      visible: true,
      isAiSuggestion: false,
      isGlobalTag: true,
      labelName: "道路",
      ...createDefaultRoadAttributes(),
    },
  ];
}

/** 两次审核的设计样例：今天张三三条批注，昨天李四两条批注。 */
export function createInitialImageAnnotationComments(): ImageAnnotationComment[] {
  return [
    {
      id: "comment-1",
      order: 1,
      labelName: "样本",
      reason: "所有标签未贴边。",
      type: "suggestion",
      review: {
        id: "review-example-1",
        createdAt: "2026-10-22T10:30:00+08:00",
        reviewer: "张三",
      },
    },
    {
      id: "comment-2",
      order: 2,
      labelName: "车辆1",
      reason: "车牌号未填写",
      type: "must-fix",
      review: {
        id: "review-example-1",
        createdAt: "2026-10-22T10:30:00+08:00",
        reviewer: "张三",
      },
    },
    {
      id: "comment-3",
      order: 3,
      labelName: "行人1",
      reason: "是否戴口罩信息有误",
      type: "must-fix",
      review: {
        id: "review-example-1",
        createdAt: "2026-10-22T10:30:00+08:00",
        reviewer: "张三",
      },
    },
    {
      id: "comment-4",
      order: 4,
      labelName: "车辆2",
      reason: "标注框范围偏大，请贴合车辆边缘。",
      type: "suggestion",
      review: {
        id: "review-example-2",
        createdAt: "2026-10-21T16:20:00+08:00",
        reviewer: "李四",
      },
    },
    {
      id: "comment-5",
      order: 5,
      labelName: "行人1",
      reason: "遮挡属性与图像不一致。",
      type: "must-fix",
      review: {
        id: "review-example-2",
        createdAt: "2026-10-21T16:20:00+08:00",
        reviewer: "李四",
      },
    },
  ];
}
