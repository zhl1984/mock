import { fileURLToPath } from "node:url";
import { createServer } from "vite";

// 设计预览始终使用隔离仓库，避免从其他目录启动时读取错误的env和Mock。
const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
// 依赖可复用现有安装，但优化缓存必须独立，不能清理原项目3000服务的缓存。
const server = await createServer({
  root,
  cacheDir: ".temp/vite-multimodal-preview",
  server: { host: "127.0.0.1", port: 4318, strictPort: true, open: false },
});
await server.listen();
server.printUrls();
