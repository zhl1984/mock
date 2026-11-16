import { getMultimodalDesign } from "@/api/multimodal-design";
import type { ProjectListItem } from "@/api/project";
export const MULTIMODAL_DESIGN_PROJECT_CODE = "PJ-MM-DESIGN";

/** 设计项目投影到现有列表，不把新配置写入传统项目及模板协议。 */
export async function getMultimodalDesignProjectRow(): Promise<ProjectListItem | null> {
  const state = await getMultimodalDesign();
  // 尚未保存或体验前不额外添加项目；预研入口始终可见。
  if (state.revision === 0) return null;
  const allPublished =
    state.batches.length > 0 &&
    state.batches.every((batch) => batch.status === "published");
  return {
    projectId: 990001,
    projectCode: MULTIMODAL_DESIGN_PROJECT_CODE,
    projectName: state.config.projectName,
    projectDesc: state.config.prompt,
    annotationTypeId: 4,
    deadline: "",
    dataCount: state.sampleSets[state.config.inputMode].length,
    batchSize: state.config.inputMode === "image" ? state.config.batchSize : 1,
    projectStatus: allPublished ? "COMPLETED" : "PROCESSING",
    iterationEnabled: false,
  };
}
