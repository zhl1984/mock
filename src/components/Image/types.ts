/** 图片仅包含原图地址与可选缩略图。 */
export interface ImageInfo {
  thumbnail?: string;
  src: string;

  name?: string;
}
export type ImageSource = string | ImageInfo;
/** 统一字符串输入，不修改调用方数据。 */
export function normalizeImage(value: ImageSource): ImageInfo {
  return typeof value === "string" ? { src: value } : value;
}
/** 将外部索引限制在有效范围，兼容空集合。 */
export function clampIndex(value: number, length: number): number {
  return Number.isFinite(value)
    ? Math.max(0, Math.min(Math.trunc(value), Math.max(0, length - 1)))
    : 0;
}

/** 三个图片组件共用的加载与过渡配置。 */
export type ImageLoadMode = "direct" | "fetch";
export type ImageTransition =
  | "auto"
  | "thumbnail"
  | "skeleton"
  | "fade"
  | "none";
