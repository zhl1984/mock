/** Callers provide three resolutions, or one URL for every resolution. */
export interface ImageInfo {
  thumbnail: string;
  src: string;
  original: string;
  name?: string;
}
export type ImageSource = string | ImageInfo;
/** Normalize a resource without mutating caller data. */
export function normalizeImage(value: ImageSource): ImageInfo {
  return typeof value === "string"
    ? { thumbnail: value, src: value, original: value }
    : value;
}
/** Clamp invalid external indices, including empty collections. */
export function clampIndex(value: number, length: number): number {
  return Number.isFinite(value)
    ? Math.max(0, Math.min(Math.trunc(value), Math.max(0, length - 1)))
    : 0;
}

/** Shared loading and transition options across all three image components. */
export type ImageLoadMode = "direct" | "fetch";
export type ImageTransition =
  | "auto"
  | "thumbnail"
  | "skeleton"
  | "fade"
  | "none";
