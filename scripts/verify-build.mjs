import { readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const output = fileURLToPath(new URL("../dist/", import.meta.url));

/** 检查部署必需入口与脚本，避免空目录被误认为构建成功。 */
async function verifyBuild() {
  for (const entry of [
    "index.html",
    "ct-designer/index.html",
    "ct-designer/app-config.js",
  ]) {
    const details = await stat(path.join(output, entry));
    if (!details.isFile() || details.size === 0) {
      throw new Error(`Invalid build output: ${entry}`);
    }
  }
  const assets = await readdir(path.join(output, "assets"));
  if (!assets.some((asset) => asset.endsWith(".js"))) {
    throw new Error("Missing management application scripts in dist/assets/");
  }
  console.log("Build output verified: management app and CT designer.");
}

await verifyBuild();
