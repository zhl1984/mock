import { checkEmbeddedLocalApi } from "./verify-embedded-local.mjs";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import ts from "typescript";

/** 使用语法树识别网络调用，注释和普通字符串不视为执行入口。 */
export function inspectSource(source, filename) {
  const code = filename.endsWith(".vue")
    ? [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
        .map((match) => match[1])
        .join("\n")
    : source;
  const tree = ts.createSourceFile(
    filename,
    code,
    ts.ScriptTarget.Latest,
    true,
  );
  const problems = [];
  const staticAssets = filename
    .replaceAll("\\", "/")
    .endsWith("src/mock/shared/static-assets.ts");
  function visit(node) {
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) {
      const module = node.moduleSpecifier.text;
      if (
        ["axios", "@uppy/tus", "@uppy/golden-retriever"].includes(module) ||
        /(?:^|\/)api\/http$/.test(module) ||
        module === "./http"
      )
        problems.push(`network import ${module}`);
    }
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const expression = node.expression.getText(tree);
      if (
        (/^(?:(?:window|globalThis)\.)?fetch$/.test(expression) &&
          !staticAssets) ||
        /(?:^|\.)(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon)$/.test(
          expression,
        )
      )
        problems.push(`network call ${expression}`);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return problems;
}
/** 所有管理端源码参与审计，测试及生成的声明不构成运行时传输入口。 */
export async function checkLocalApi(root) {
  const problems = [];
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(file);
      else if (
        /\.(?:ts|vue|js)$/.test(file) &&
        !/\.(?:test|d)\.ts$/.test(file) &&
        !file.includes(`${path.sep}test${path.sep}`)
      ) {
        for (const problem of inspectSource(await readFile(file, "utf8"), file))
          problems.push(`${path.relative(root, file)}: ${problem}`);
      }
    }
  }
  await walk(path.join(root, "src"));
  await walk(path.join(root, "point-cloud-designer", "src", "api"));
  problems.push(...(await checkEmbeddedLocalApi(root)));
  return problems;
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const problems = await checkLocalApi(process.cwd());
  if (process.argv.includes("--built"))
    problems.push(...(await checkEmbeddedLocalApi(process.cwd(), "dist")));
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exitCode = 1;
  } else
    console.log("UI local API check passed: no business network transports");
}
