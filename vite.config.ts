import { fileURLToPath, URL } from "node:url";
import { createHash, randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";

import legacy from "@vitejs/plugin-legacy";
import vue from "@vitejs/plugin-vue";
import Components from "unplugin-vue-components/vite";
import { AntDesignVueResolver } from "unplugin-vue-components/resolvers";
import { defineConfig, loadEnv } from "vite";
import { pagePrdBuildPlugin } from "./scripts/page-prd-build.js";
import { pagePrdIntegrationPlugin } from "./scripts/page-prd-integration.js";
import { mockFileStoragePlugin } from "./scripts/mock-file-storage.js";

export default defineConfig(({ mode, command, isPreview }) => {
  // 根据当前工作目录中的 `mode` 加载 .env 文件
  // 设置第三个参数为 '' 来加载所有环境变量，而不管是否有
  // `VITE_` 前缀。
  const env = loadEnv(mode, process.cwd(), "");
  const assetVersion = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const developmentServer = command === "serve" && !isPreview;
  return {
    // 每次开发启动更换优化配置哈希，旧浏览器入口不再复用同一依赖 URL。
    ...(developmentServer
      ? {
          optimizeDeps: {
            esbuildOptions: {
              define: {
                __DEV_DEPENDENCY_CACHE_GENERATION__:
                  JSON.stringify(randomUUID()),
              },
            },
          },
        }
      : {}),
    define: {
      __ASSET_VERSION__: JSON.stringify(assetVersion),
    },
    plugins: [
      mockFileStoragePlugin(),
      pagePrdBuildPlugin(),
      pagePrdIntegrationPlugin(),
      vue(),
      Components({
        dts: "src/types/components.d.ts",
        resolvers: [AntDesignVueResolver({ importStyle: false })],
      }),
      legacy({
        targets: [
          "Chrome >= 64",
          "Edge >= 79",
          "Firefox >= 67",
          "Safari >= 12",
        ],
      }),
    ],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    build: {
      target: "es2015",
      minify: "terser",
      sourcemap: true,
      emptyOutDir: true,
      terserOptions: {
        compress: {
          keep_infinity: true,
          drop_console: process.env.NODE_ENV !== "development",
        },
      },
      chunkSizeWarningLimit: 2000,
    },
    server: {
      // Vite 默认长期缓存预构建依赖；开发资源需重新请求，避免引用已替换的 chunk。
      ...(developmentServer
        ? {
            headers: {
              "Cache-Control": "no-store",
              // 启动器仅复用相同项目目录；摘要不暴露本机目录原文。
              "X-Dev-Project": createHash("sha256")
                .update(realpathSync(process.cwd()))
                .digest("hex"),
            },
          }
        : {}),
      open: true,
      host: true,
      port: 3000,
      strictPort: true,
      // Static preview has no backend target; avoid installing an invalid proxy.
      proxy:
        env.VITE_API_BASE_URL && env.VITE_PROXY_URL
          ? {
              // "/rock/mock/": {
              //   target: "http://192.168.16.38:40001",
              //   changeOrigin: true,
              //   rewrite: (path) => path.replace(/^\/rock\/mock/, "/mock/594"),
              //   ws: true,
              // },
              [env.VITE_API_BASE_URL]: {
                target: env.VITE_PROXY_URL,
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/api\//, ""),
                ws: true,
              },
            }
          : undefined,
    },
    test: {
      environment: "jsdom",
      // 仅扫描管理端及其构建脚本的测试。
      include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    },
  };
});
