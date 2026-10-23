import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { prepareMedicalDesigner } from "./medical-designer.mjs";

const previewUrl = "http://127.0.0.1:3000/";
const localDesignConstraintsUrl = new URL(
  "../.codex/local-design-constraints.md",
  import.meta.url,
);

/** 启动前读取本地设计约束，使每次预览都明确当前页面实现边界。 */
async function printLocalDesignConstraints() {
  try {
    const constraints = await readFile(localDesignConstraintsUrl, "utf8");
    console.log(`Local design constraints:\n${constraints.trim()}\n`);
  } catch {
    // 本地约束文件不随 Git 分发，缺失时不阻塞其他开发者启动项目。
    console.warn("Local design constraints not found; continuing startup.");
  }
}

await printLocalDesignConstraints();
await prepareMedicalDesigner();

try {
  const response = await fetch(previewUrl, { method: "HEAD" });

  if (response.ok) {
    console.log(`Local preview is already running: ${previewUrl}`);
    process.exit(0);
  }
} catch {
  // 端口不可访问时启动新的 Vite 开发服务器。
}

console.log(`Starting local preview: ${previewUrl}`);
const viteProcess = spawn(
  process.execPath,
  [
    fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url)),
    "--host",
    "127.0.0.1",
  ],
  { stdio: "inherit" },
);

viteProcess.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});
