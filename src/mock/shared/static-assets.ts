/** 静态资源仅允许当前站点随构建发布的媒体或当前页面的内存文件。 */
export function resolveLocalAssetUrl(value: string): string {
  // 内存文件和内联资源不依赖浏览器 location，也不产生网络请求。
  if (/^(?:blob|data):/.test(value)) return new URL(value).href;
  const url = new URL(value, window.location.href);
  if (["blob:", "data:"].includes(url.protocol)) return url.href;
  // 拒绝跨源地址和后端路径；此入口只读取随现有构建发布的静态素材。
  if (
    url.origin !== window.location.origin ||
    /\/(?:api|__mock-data)(?:\/|$)/.test(url.pathname)
  )
    throw new Error("Only bundled local assets are available in the UI branch");
  return url.href;
}

/** 下载原始静态字节；不以占位文本冒充图片、视频或其他文件内容。 */
export async function readLocalAsset(value: string): Promise<Response> {
  const response = await fetch(resolveLocalAssetUrl(value), {
    redirect: "error",
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("Local asset unavailable");
  return response;
}
