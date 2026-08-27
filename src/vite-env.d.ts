/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PC_TOOL_URL?: string;
  readonly VITE_TUS_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
