import "vue-router";

import type { Component } from "vue";

export type AppLayout = "fullscreen" | "main";

declare module "vue-router" {
  interface RouteMeta {
    layout: AppLayout;
    groupKey?: string;
    groupOrder?: number;
    icon?: Component;
    menu?: boolean;
    order?: number;
    requiresAuth?: boolean;
    titleKey?: string;
  }
}

export {};
