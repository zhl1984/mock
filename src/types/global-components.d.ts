declare module "vue" {
  export interface GlobalComponents {
    DmIconFont: (typeof import("@/components/IconFont.vue"))["default"];
  }
}

export {};
