declare module "vue" {
  export interface GlobalComponents {
    DmImageLoader: (typeof import("@/components/Image/ImageLoader.vue"))["default"];
    DmImageViewer: (typeof import("@/components/Image/ImageViewer.vue"))["default"];
    DmImagePreviewOverlay: (typeof import("@/components/Image/ImagePreviewOverlay.vue"))["default"];
    DmAppTable: (typeof import("@/components/Table/index.vue"))["default"];
    DmAppFormHeader: (typeof import("@/components/Form/FormHeader.vue"))["default"];
    DmIconFont: (typeof import("@/components/IconFont.vue"))["default"];
  }
}

export {};
