/// <reference types="vite/client" />

declare const __ASSET_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_IMAGE_TOOL_URL?: string;
  readonly VITE_PC_TOOL_URL?: string;
  /** 具身智能标注工作台地址；工具部署后配置，未配置时工作台跳转提示失败。 */
  readonly VITE_EMBODIED_TOOL_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
