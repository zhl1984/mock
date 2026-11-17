import { fileURLToPath } from "node:url";
import { createServer } from "vite";

// 设计预览始终使用隔离仓库，避免从其他目录启动时读取错误的env和Mock。
const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
// 远端模型CORS不开放4318；只在此隔离服务中按固定目标同源转发。
const modelApi = new URL(
  "https://u619798-ys2v-7eafc909.weste.seetacloud.com:8443/api/platform",
);
const modelProxy = "/__multimodal-preview-api";
// 依赖可复用现有安装，但优化缓存必须独立，不能清理原项目3000服务的缓存。
const server = await createServer({
  root,
  cacheDir: ".temp/vite-multimodal-preview",
  define: {
    "import.meta.env.VITE_LLM_PREVIEW_API_BASE": JSON.stringify(modelProxy),
  },
  server: {
    host: "127.0.0.1",
    port: 4318,
    strictPort: true,
    open: false,
    proxy: {
      [modelProxy]: {
        target: modelApi.origin,
        changeOrigin: true,
        rewrite: (path) => modelApi.pathname + path.slice(modelProxy.length),
      },
    },
  },
});
await server.listen();
server.printUrls();
