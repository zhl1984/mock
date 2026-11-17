import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  readIterations,
  updateIterations,
  migrateIterations,
} from "../assets/integration-source/designs/prd-review-v1/iterations.mjs";

/** 明确指定版本后增量更新正文；迁移单独显式执行，禁止猜测未标记历史的初始版本。 */
async function main() {
  const [file, flag, version, source, ...extra] = process.argv.slice(2);
  if (
    !file ||
    !["--version", "--migrate"].includes(flag) ||
    !version ||
    extra.length ||
    (flag === "--version" && !source)
  )
    throw new Error(
      "用法: update-iteration.mjs <页面.md> --version <迭代> <新正文.md> 或 --migrate <初始版本> [最新版本]",
    );
  const path = resolve(file),
    current = await readFile(path, "utf8");
  const next =
    flag === "--migrate"
      ? migrateIterations(current, version, source || "v0.9")
      : updateIterations(
          current,
          readIterations(await readFile(source, "utf8")).body,
          version,
        );
  if (next === current) {
    console.log("正文与迭代归属无变化");
    return;
  }
  // 写入前保留原文件；既有备份不可覆盖，避免第二次迁移抹去回退依据。
  await writeFile(path + ".bak-" + Date.now(), current, { flag: "wx" });
  await writeFile(path, next, "utf8");
  console.log(
    "已更新 " + path + "；原文保留为 .bak-时间戳，功能确认修订请按项目约定维护",
  );
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
