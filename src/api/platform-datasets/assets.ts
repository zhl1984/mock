import type { CatalogStore } from ".";
import type { SampleFile } from "./catalog";

/** 将快照中的不可变文件引用解析到当前仍可访问的源文件。 */
export function assetUrl(
  store: CatalogStore,
  file: SampleFile,
): string | undefined {
  if (!file.href) return undefined;
  if (file.href.startsWith("/") && !file.href.startsWith("//"))
    return `${import.meta.env.BASE_URL}${file.href.slice(1)}`;
  return store.assets[file.href];
}
