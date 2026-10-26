import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

type SdkMode = "scenario" | "tracking";

interface SdkBuildDefinition {
  entry: string;
  globalName: string;
  filePrefix: string;
  useVue: boolean;
  trackingHttpAlias: boolean;
}

/** 各 SDK 仅维护入口和发布差异，通用构建逻辑由下方统一处理。 */
const sdkDefinitions: Record<SdkMode, SdkBuildDefinition> = {
  scenario: {
    entry: "./src/sdk/scenario.ts",
    globalName: "ScenarioSDK",
    filePrefix: "scenario-client",
    useVue: true,
    trackingHttpAlias: false,
  },
  tracking: {
    entry: "./src/sdk/tracking.ts",
    globalName: "TrackingSDK",
    filePrefix: "tracking",
    useVue: false,
    trackingHttpAlias: true,
  },
};

/** 统一构建两个独立 SDK；通过 --mode scenario 或 --mode tracking 选择入口。 */
export default defineConfig(({ mode }) => {
  const sdkMode = (mode in sdkDefinitions ? mode : "scenario") as SdkMode;
  const definition = sdkDefinitions[sdkMode];

  return {
    plugins: definition.useVue ? [vue()] : undefined,
    resolve: {
      alias: definition.trackingHttpAlias
        ? [
            {
              // 精确别名必须先于通用 @ 别名，避免解析到平台 HTTP 模块。
              find: /^@\/api\/tracking\/http$/,
              replacement: fileURLToPath(
                new URL("./src/api/tracking/sdk.ts", import.meta.url),
              ),
            },
            {
              find: "@",
              replacement: fileURLToPath(new URL("./src", import.meta.url)),
            },
          ]
        : { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    publicDir: false,
    build: {
      outDir: "dist/sdk",
      emptyOutDir: false,
      target: "es2020",
      minify: "terser",
      terserOptions: { compress: { drop_console: false } },
      sourcemap: true,
      lib: {
        entry: fileURLToPath(new URL(definition.entry, import.meta.url)),
        name: definition.globalName,
        formats: ["iife", "es"],
        fileName: (format) => {
          return format === "iife"
            ? `${definition.filePrefix}.js`
            : `${definition.filePrefix}.es.js`;
        },
      },
    },
  };
});
