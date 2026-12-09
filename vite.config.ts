import { fileURLToPath, URL } from "node:url";

import legacy from "@vitejs/plugin-legacy";
import vue from "@vitejs/plugin-vue";
import Components from "unplugin-vue-components/vite";
import { AntDesignVueResolver } from "unplugin-vue-components/resolvers";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // 根据当前工作目录中的 `mode` 加载 .env 文件
  // 设置第三个参数为 '' 来加载所有环境变量，而不管是否有
  // `VITE_` 前缀。
  const env = loadEnv(mode, process.cwd(), "");
  const gatewayUrl = env.VITE_PROXY_URL?.replace(/\/+$/, "");
  const apiProxy = {
    target: env.VITE_PROXY_URL,
    changeOrigin: true,
    ws: true,
  };
  return {
    plugins: [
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
    optimizeDeps: {
      // 水印是轻量 ESM，直接加载以避免主布局首次进入时触发依赖重新预构建。
      exclude: ["@autolabeling/fe-libs/watermark"],
    },
    build: {
      target: "es2015",
      minify: "terser",
      // 发布产物不包含源码映射，避免线上还原原始源码。
      sourcemap: false,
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
      open: true,
      host: true,
      port: 3000,
      proxy: {
        // 服务前缀优先匹配。独立目标可配置为服务根地址，默认由网关接收完整前缀。
        "^/api/dataset/": {
          ...apiProxy,
          target: env.VITE_DATASET_PROXY_URL || `${gatewayUrl}/dataset/`,
          rewrite: (path) => path.replace(/^\/api\/dataset\//, "/"),
        },
        "^/api/production/": {
          ...apiProxy,
          target: env.VITE_PRODUCTION_PROXY_URL || `${gatewayUrl}/production/`,
          rewrite: (path) => path.replace(/^\/api\/production\//, "/"),
        },
        "^/api/": {
          ...apiProxy,
          rewrite: (path) => path.replace(/^\/api\//, "/"),
        },
      },
    },
    test: {
      environment: "jsdom",
    },
  };
});
