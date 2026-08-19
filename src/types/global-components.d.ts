declare module "vue" {
  export interface GlobalComponents {
    DmIconFont: (typeof import("@/components/IconFont.vue"))["default"];
    DmWatermark: (typeof import("@/components/Watermark.vue"))["default"];
  }
}

export {};
