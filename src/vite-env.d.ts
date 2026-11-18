/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** public 静态资源统一版本，仅修改资源时在 .env 手动递增。 */
  readonly VITE_PUBLIC_VERSION: string;
  readonly VITE_IMAGE_TOOL_URL?: string;
  readonly VITE_PC_TOOL_URL?: string;
  /** 具身智能标注工作台地址；工具部署后配置，未配置时工作台跳转提示失败。 */
  readonly VITE_EMBODIED_TOOL_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
