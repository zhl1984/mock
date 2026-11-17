/// <reference types="vite/client" />

declare const __ASSET_VERSION__: string;

interface ImportMetaEnv {
  /** 仅专用本地设计启动器注入，结构生成经同源代理访问既有模型。 */
  readonly VITE_LLM_PREVIEW_API_BASE?: string;
  readonly VITE_PC_TOOL_URL?: string;
  readonly VITE_TUS_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
