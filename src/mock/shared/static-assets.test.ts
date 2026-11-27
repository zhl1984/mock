import { afterEach, expect, it, vi } from "vitest";
import { readLocalAsset, resolveLocalAssetUrl } from "./static-assets";
afterEach(() => vi.unstubAllGlobals());
/** 只允许本地素材读取，不能借下载入口访问真实服务。 */
it("拒绝跨源资源及后端路径，保留静态媒体和内存文件", async () => {
  expect(() =>
    resolveLocalAssetUrl("https://external.invalid/a.jpg"),
  ).toThrow();
  expect(() => resolveLocalAssetUrl("/api/files/a")).toThrow();
  expect(() => resolveLocalAssetUrl("/__mock-data/records/a")).toThrow();
  expect(resolveLocalAssetUrl("/media/a.jpg")).toContain("/media/a.jpg");
  expect(resolveLocalAssetUrl("blob:http://localhost/file")).toContain("blob:");
  const network = vi.fn().mockResolvedValue(new Response("asset"));
  vi.stubGlobal("fetch", network);
  await readLocalAsset("/media/a.jpg");
  expect(network).toHaveBeenCalledTimes(1);
});
