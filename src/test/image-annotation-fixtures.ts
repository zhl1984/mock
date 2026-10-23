import { createInitialImageAnnotationResults } from "@/views/image-annotation-workbench/mock-data";
import type { ImageAnnotationResult } from "@/views/image-annotation-workbench/types";

/** 显式构造测试对象，交互测试不依赖工作台是否提供预标注。 */
export function createImageAnnotationTestResults(): ImageAnnotationResult[] {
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
    ...createInitialImageAnnotationResults(),
  ];
}
