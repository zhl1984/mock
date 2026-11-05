import { fileURLToPath } from "node:url";
// 演示 iframe 只构建通信客户端，不加载业务路由。
export default {
  publicDir: false,
  build: {
    outDir: fileURLToPath(new URL("../docs/public/sdk/", import.meta.url)),
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(
        new URL(
          "../../src/views/scenario-iframe/messages/platform.js",
          import.meta.url,
        ),
      ),
      formats: ["es"],
      fileName: () => "demo-platform.es.js",
    },
  },
};
