import { IMAGE_ANNOTATION_SAMPLES } from "./image-annotation-samples";

const bundledSampleUrls = new Map(
  IMAGE_ANNOTATION_SAMPLES.map(({ id, imageUrl }) => [
    `/src/assets/image-annotation-samples/${id}.png`,
    imageUrl,
  ]),
);

/** 将数据集和任务快照中的图片路径解析为浏览器可加载的地址。 */
export function resolveSampleImageUrl(
  imagePath: string | null | undefined,
  baseUrl: string = import.meta.env.VITE_API_BASE_URL ?? "",
): string {
  const path = imagePath?.trim() ?? "";
  if (!path) return "";
  if (/^(?:[a-z][a-z\d+\-.]*:\/\/|\/\/|data:|blob:)/i.test(path)) return path;

  // 旧试标快照的开发路径通过同一素材的 Vite 导入取得打包地址。
  if (/^\/(?:src\/assets|assets)\//.test(path))
    return bundledSampleUrls.get(path) ?? path;

  const base = baseUrl.replace(/\/+$/, "");
  const rootedPath = `/${path.replace(/^\/+/, "")}`;
  // 已指向 API 的地址直接使用，避免重复拼接 /api。
  if (!base || rootedPath.startsWith(`${base}/`)) return rootedPath;
  return `${base}${rootedPath}`;
}
