import createCloneProxy from "./clone-proxy";

/** 工作台设计器编码，与后端 `designerCode` 协议保持一致。 */
export enum ScenarioDesignerCode {
  /** 3D 点云标注工作台。 */
  PointCloud3D = "3D_DY",
  /** 2D 图像标注工作台。 */
  Image2D = "IMAGE_2D_DESIGNER",
  /** 医疗影像标注工作台。 */
  Medical = "CT_DESIGNER",
  /** 具身智能标注工作台。 */
  EmbodiedIntelligence = "IMAGE_EMBODIED_INTELLIGENCE_DESIGNER",
}

export type SCENARIO_TYPE = `${ScenarioDesignerCode}`;

export const SCENARIO_URL_MAPPING: Record<SCENARIO_TYPE, string | undefined> =
  createCloneProxy({
    [ScenarioDesignerCode.PointCloud3D]: import.meta.env.VITE_PC_TOOL_URL,
    [ScenarioDesignerCode.Image2D]: import.meta.env.VITE_IMAGE_TOOL_URL,
    [ScenarioDesignerCode.Medical]: import.meta.env.VITE_HEALTH_TOOL_URL,
    // 具身智能工作台地址待工具部署后在 .env 配置 VITE_EMBODIED_TOOL_URL；未配置时跳转统一提示失败。
    [ScenarioDesignerCode.EmbodiedIntelligence]:
      import.meta.env.VITE_EMBODIED_TOOL_URL,
  });
