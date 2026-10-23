import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// 由统一 build 在应用构建后执行，SDK 随应用一起发布，不复制平台 public 资源。
export default defineConfig({
  // 场景入口依赖 Vue 单文件组件，构建时需要 Vue 插件转换。
  plugins: [vue()],
  resolve: {
    alias: [
      {
        // 与平台源码保持一致，供 SDK 依赖解析内部模块。
        find: "@",
        replacement: fileURLToPath(new URL("./src", import.meta.url)),
      },
    ],
  },
  // SDK 无需复制平台 public 目录中的静态资源。
  publicDir: false,
  build: {
    // 保持场景 SDK 已有发布路径，与埋点 SDK 分目录输出。
    outDir: "dist/sdk",
    // 仅清理 SDK 子目录，避免旧 hash 文件残留；不影响 dist 中的应用产物。
    emptyOutDir: true,
    // 输出面向现代浏览器的语法，不为旧浏览器补充垫片。
    target: "es2020",
    // SDK 用于外部场景调试，保留导出文件中的 console 日志。
    minify: "terser",
    terserOptions: {
      compress: {
        // 保留宿主调试所需日志，不随生产压缩删除。
        drop_console: false,
      },
    },
    // 供外部场景定位 SDK 内部问题。
    sourcemap: true,
    lib: {
      // 沿用场景通讯公共入口，保持现有导出能力。
      entry: fileURLToPath(
        new URL(
          "./src/views/scenario-iframe/messages/scenario.js",
          import.meta.url,
        ),
      ),
      // IIFE 通过 window.ScenarioSDK 暴露公共能力。
      name: "ScenarioSDK",
      // 分别供普通 script 和模块化场景使用。
      formats: ["iife", "es"],
      // 外部引用固定路径，不依赖应用 hash chunk；ES 产物供模块化场景使用。
      fileName: (format) =>
        format === "iife" ? "scenario-client.js" : "scenario-client.es.js",
    },
  },
});
