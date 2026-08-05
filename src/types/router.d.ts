import "vue-router";

export type AppLayout = "fullscreen" | "main";

declare module "vue-router" {
  interface RouteMeta {
    layout: AppLayout;
    menu?: boolean;
    order?: number;
    requiresAuth?: boolean;
    titleKey?: string;
  }
}

export {};
