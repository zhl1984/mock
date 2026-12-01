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
  const workflowExecution =
    developmentServer && env.ANNOTATION_WORKFLOW_EXECUTION === "1";
  const pilotTarget = env.ANNOTATION_WF1002_TARGET;
  const pilotToken = env.ANNOTATION_WF1002_TOKEN;
  const workflowPilot =
    workflowExecution &&
    !!pilotToken &&
    /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(pilotTarget ?? "");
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
      __WF1002_LOCAL__: workflowPilot,
      __WORKFLOW_EXECUTION__: workflowExecution,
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
      host: "127.0.0.1",
      fs: {
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem}",
          "**/.git/**",
          "**/mock/data/rerank-*.json",
          "**/mock/data/workflow-dataset-runs*.json",
          "**/mock/data/project-workflow-releases-v1.json",
        ],
      },
      port: 3000,
      strictPort: true,
      // Static preview has no backend target; avoid installing an invalid proxy.
      proxy: {
        ...(workflowPilot
          ? {
              "/__wf1002": {
                target: pilotTarget,
                rewrite: (path: string) =>
                  path.replace(/^\/__wf1002/, "/api/platform"),
                bypass(request) {
                  // Operator credentials are only attached to same-origin requests on the loopback UI.
                  const host = request.headers.host;
                  const origin = request.headers.origin;
                  if (
                    host !== "127.0.0.1:3000" ||
                    (origin && origin !== "http://127.0.0.1:3000") ||
                    request.headers["sec-fetch-site"] !== "same-origin"
                  ) {
                    return false;
                  }
                  if (
                    request.url?.split("?")[0] === "/__wf1002/workflows/WF-1002"
                  )
                    request.headers["x-workflow-token"] = pilotToken;
                },
              },
            }
          : {}),
        ...(env.VITE_API_BASE_URL && env.VITE_PROXY_URL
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
          : {}),
      },
    },
    test: {
      environment: "jsdom",
      // 仅扫描管理端及其构建脚本的测试。
      include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    },
  };
});
