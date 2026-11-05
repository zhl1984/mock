import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
const target = fileURLToPath(new URL("../docs/public/sdk/", import.meta.url));

// 复用真实发布配置；Node 直接执行 Vite，避免 Windows 的 .cmd shell 差异。
for (const mode of ["tracking", "scenario"])
  execFileSync(
    process.execPath,
    [
      resolve(root, "node_modules/vite/bin/vite.js"),
      "build",
      "--config",
      "vite.sdk.config.ts",
      "--mode",
      mode,
      "--outDir",
      target,
    ],
    {
      cwd: root,
      stdio: "inherit",
      // 仅覆盖 Demo 产物的编译环境，不继承真实 API 地址或修改 SDK 源码。
      env: {
        ...process.env,
        VITE_API_BASE_URL: "https://tracking-demo.invalid",
      },
    },
  );

// 演示平台单独构建，不修改正式 SDK 导出。
execFileSync(
  process.execPath,
  [
    resolve(root, "node_modules/vite/bin/vite.js"),
    "build",
    "--config",
    "demo/scripts/platform.config.mjs",
  ],
  { cwd: root, stdio: "inherit" },
);
