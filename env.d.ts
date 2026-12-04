/// <reference types="vite/client" />

declare module "*.vue" {
  import type { DefineComponent } from "vue";

  const component: DefineComponent;
  export default component;
}

declare const __WF1002_LOCAL__: boolean;
declare const __WORKFLOW_EXECUTION__: boolean;
