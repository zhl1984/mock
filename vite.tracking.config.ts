import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";

/** 独立通用埋点 SDK，与场景通讯分别构建、发布和引用。 */
export default defineConfig({
  resolve: {
    alias: {
      // SDK 构建将 Tracking 固定导入的 HTTP 服务替换为轻量实现，避免引入平台 UI 依赖。
      "@/api/tracking/http": fileURLToPath(
        new URL("./src/api/tracking/sdk.ts", import.meta.url),
      ),
      // 与平台源码共用路径别名，SDK 仍从独立入口收集依赖。
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  // 不复制平台静态资源，保持 SDK 产物独立。
  publicDir: false,
  build: {
    // 独立输出目录，避免清理场景通讯 SDK 的产物。
    outDir: "dist/tracking",
    // 仅清理本 SDK 输出目录，避免旧版本文件残留。
    emptyOutDir: true,
    // 面向支持现代图形能力的浏览器输出，不额外引入旧浏览器垫片。
    target: "es2020",
    // 显式使用 Terser，以控制压缩时的日志保留策略。
    minify: "terser",
    // 通用埋点接口尚未设计，必须保留 console 服务输出。
    terserOptions: { compress: { drop_console: false } },
    // 便于宿主定位 SDK 内部问题。
    sourcemap: true,
    lib: {
      // 独立入口避免引入场景通讯或平台 UI 依赖。
      entry: fileURLToPath(new URL("./src/sdk/tracking.ts", import.meta.url)),
      // IIFE 通过 window.TrackingSDK 暴露公共能力。
      name: "TrackingSDK",
      // 同时支持普通 script 和 ES 模块接入。
      formats: ["iife", "es"],
      /** 保持固定文件名，供 script 与 ES 模块分别接入。 */
      fileName: (format) =>
        format === "iife" ? "tracking.js" : "tracking.es.js",
    },
  },
});
