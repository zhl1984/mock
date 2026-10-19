import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// 由统一 build 在应用构建后执行，SDK 随应用一起发布，不复制平台 public 资源。
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  publicDir: false,
  build: {
    outDir: "dist/sdk",
    // 保留前一步应用构建产物，SDK 固定文件名仅覆盖自己的输出。
    emptyOutDir: false,
    target: "es2020",
    // SDK 用于外部场景调试，保留导出文件中的 console 日志。
    minify: "terser",
    terserOptions: {
      compress: {
        drop_console: false,
      },
    },
    sourcemap: true,
    rollupOptions: {
      treeshake: {
        // SDK 当前仅使用写入占位函数；未使用的 API 定义模块无需初始化其应用依赖。
        // 后续显式引用真实请求函数时，其鉴权与 HTTP 依赖仍会正常参与构建。
        moduleSideEffects: (id) =>
          !/\/src\/api\/(annotation-task|label)\.ts$/.test(
            id.replace(/\\/g, "/"),
          ),
      },
    },
    lib: {
      entry: fileURLToPath(
        new URL(
          "./src/views/scenario-iframe/messages/scenario.js",
          import.meta.url,
        ),
      ),
      name: "ScenarioSDK",
      formats: ["iife", "es"],
      // 外部引用固定路径，不依赖应用 hash chunk；ES 产物供模块化场景使用。
      fileName: (format) =>
        format === "iife" ? "scenario-client.js" : "scenario-client.es.js",
    },
  },
});
