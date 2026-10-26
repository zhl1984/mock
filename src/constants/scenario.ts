import createCloneProxy from "./clone-proxy";

export type SCENARIO_TYPE = "3D_DY" | "CT_DESIGNER";

export const SCENARIO_URL_MAPPING: Record<SCENARIO_TYPE, string | undefined> =
  createCloneProxy({
    "3D_DY": import.meta.env.VITE_PC_TOOL_URL,
    // 保留后端枚举兼容，医疗工作台已下线，不再配置跳转地址。
    CT_DESIGNER: undefined,
  });
