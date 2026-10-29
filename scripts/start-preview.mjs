import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const previewUrl = "http://127.0.0.1:3000/";
const projectRoot = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
const projectId = createHash("sha256").update(projectRoot).digest("hex");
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
let activeResponse;
try {
  activeResponse = await fetch(previewUrl, {
    method: "HEAD",
    signal: AbortSignal.timeout(3000),
  });
} catch (error) {
  // 只有连接被拒绝才能判定端口空闲；超时等未知状态不能当作当前项目已启动。
  if (error?.cause?.code !== "ECONNREFUSED") {
    console.error(`Cannot verify local preview on port 3000: ${error.message}`);
    process.exit(1);
  }
}

// 其他项目也可能返回200；必须验证目录身份，不能静默复用错误页面。
if (activeResponse) {
  if (
    activeResponse.ok &&
    activeResponse.headers.get("X-Dev-Project") === projectId
  ) {
    console.log(`Local preview is already running: ${previewUrl}`);
    process.exit(0);
  }
  console.error(
    "Port 3000 is occupied by another or unverified project. Stop that server before starting this project.",
  );
  process.exit(1);
}

console.log(`Starting local preview: ${previewUrl}`);
const viteProcess = spawn(
  process.execPath,
  [
    fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url)),
    "--host",
    "127.0.0.1",
    "--port",
    "3000",
    "--strictPort",
  ],
  { stdio: "inherit", cwd: projectRoot },
);

viteProcess.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});
