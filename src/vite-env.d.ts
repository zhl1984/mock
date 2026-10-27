/// <reference types="vite/client" />

declare const __ASSET_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_IMAGE_TOOL_URL?: string;
  readonly VITE_PC_TOOL_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
