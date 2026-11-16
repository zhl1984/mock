import { embodiedWorkbench } from "../embodied/config";
import type { WorkbenchConfig } from "../types";

/** 新场景登记布局和 Viewer；场景流程在其 Viewer 内初始化。 */
export const WORKBENCH_SCENARIOS: Record<string, WorkbenchConfig> = {
  embodied: embodiedWorkbench,
};
