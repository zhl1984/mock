import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// 由统一 build 在应用构建后执行，SDK 随应用一起发布，不复制平台 public 资源。
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: [
      {
        find: "@",
        replacement: fileURLToPath(new URL("./src", import.meta.url)),
      },
    ],
  },
  publicDir: false,
  build: {
    outDir: "dist/sdk",
    // 仅清理 SDK 子目录，避免旧 hash 文件残留；不影响 dist 中的应用产物。
    emptyOutDir: true,
    target: "es2020",
    // SDK 用于外部场景调试，保留导出文件中的 console 日志。
    minify: "terser",
    terserOptions: {
      compress: {
        drop_console: false,
      },
    },
    sourcemap: true,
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
