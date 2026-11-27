import { readFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";

/** 审计宿主实际引用的历史工作台发布入口，避免只检查管理端源码。 */
export async function checkEmbeddedLocalApi(root, directory = "public") {
  const problems = [];
  for (const folder of ["point-cloud-designer", "lane-line-designer"]) {
    const html = await readFile(
      path.join(root, directory, folder, "index.html"),
      "utf8",
    );
    const entry = html.match(/src="([^"?]+\/assets\/index\.[^"?]+\.js)"/);
    if (!entry) {
      problems.push(`${folder}: missing workbench entry`);
      continue;
    }
    const source = await readFile(
      path.join(root, directory, entry[1].replace(/^\//, "")),
      "utf8",
    );
    const tree = ts.createSourceFile(
      entry[1],
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
    function visit(node) {
      if (ts.isFunctionLike(node) && node.body && ts.isBlock(node.body)) {
        const text = node.body.getText(tree);
        if (
          text.length < 900 &&
          text.includes("readOnly") &&
          text.includes("execute") &&
          text.includes("demo")
        )
          problems.push(`${folder}: legacy mode can activate real APIs`);
        if (
          text.length < 600 &&
          /\.request\(\{/.test(text) &&
          /method:["'](?:get|post|put)["']/.test(text)
        )
          problems.push(`${folder}: legacy HTTP wrapper remains`);
      }
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.expression.getText(tree) === "localStorage" &&
        node.arguments[0] &&
        ts.isCallExpression(node.arguments[0])
      )
        problems.push(`${folder}: business annotation persistence remains`);
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
  return problems;
}
