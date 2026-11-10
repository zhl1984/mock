import assert from "node:assert/strict";
import { test } from "node:test";
import * as iterations from "./iterations.mjs";
import { markdownToHtml, htmlToMarkdown } from "./document.mjs";
import { createRequire } from "node:module";
const { JSDOM } = createRequire(import.meta.url)("jsdom");

test("迁移无标识基线、显式段落及章节，正文不显示版本标识", () => {
  const source =
    "# 页面\n\n旧段落\n\n迭代归属：既有需求为 **v0.8**；仅标注 v0.9 的条目归属 v0.9。\n\n- **【v0.9 新增】** 新规则\n\n### 配置（v0.9 新增）\n\n配置内容\n\n| 名称 | 说明 |\n| --- | --- |\n| 设置 | 值 |\n";
  const result = iterations.migrateIterations(source);
  const parsed = iterations.readIterations(result);
  assert.deepEqual(parsed.iterations, ["v0.8", "v0.9"]);
  assert.doesNotMatch(parsed.body, /v0\.[89]|迭代归属/);
  assert.deepEqual(
    iterations.requirementUnits(parsed.body).map((u) => parsed.owners[u.key]),
    ["v0.8", "v0.9", "v0.9", "v0.9"],
  );
  assert.equal(iterations.migrateIterations(result), result);
});

test("修改归当前旧版本，未改项重排不改变归属，删除不丢版本", () => {
  const initial = iterations.migrateIterations(
    "# 标题\n\n旧内容\n\n- 【v0.9 新增】新内容\n",
  );
  const updated = iterations.updateIterations(
    initial,
    "# 标题\n\n- 新内容\n\n旧内容已修改\n",
    "v0.8",
  );
  const parsed = iterations.readIterations(updated);
  assert.deepEqual(
    iterations.requirementUnits(parsed.body).map((u) => parsed.owners[u.key]),
    ["v0.9", "v0.8"],
  );
  const deleted = iterations.updateIterations(
    updated,
    "# 标题\n\n旧内容已修改\n",
    "v0.8",
  );
  assert.deepEqual(iterations.readIterations(deleted).iterations, [
    "v0.8",
    "v0.9",
  ]);
});

test("版本效果仅应用正文和表格数据行，往返不写入视觉加粗", () => {
  const content = iterations.migrateIterations(
    "# 标题\n\n**旧内容**\n\n- 【v0.9 新增】新内容\n\n| 字段 | 说明 |\n| --- | --- |\n| 值 | 【v0.9 新增】规则 |\n",
  );
  const dom = new JSDOM(
    `<article>${markdownToHtml(iterations.readIterations(content).body)}</article>`,
  );
  const root = dom.window.document.querySelector("article");
  iterations.paintIterations(root, content, "v0.9");
  assert.equal(
    root.querySelector("h1").hasAttribute("data-prd-iteration"),
    false,
  );
  assert.equal(
    root.querySelector("thead tr").hasAttribute("data-prd-iteration"),
    false,
  );
  assert.equal(root.querySelector("p").dataset.prdIteration, "other");
  assert.equal(root.querySelector("li").dataset.prdIteration, "selected");
  assert.equal(root.querySelector("tbody tr").dataset.prdIteration, "selected");
  assert.equal(htmlToMarkdown(root), iterations.readIterations(content).body);
  dom.window.close();
});

test("Markdown导出完整正文，仅选中归属加粗且不泄露元数据", () => {
  const content = iterations.migrateIterations(
    "# 标题\n\n**旧内容**\n\n- 【v0.9 新增】新内容\n",
  );
  const output = iterations.exportIterationMarkdown(content, "v0.9");
  assert.match(output, /\n旧内容\n/);
  assert.match(output, /- \*\*新内容\*\*/);
  assert.doesNotMatch(output, /page-prd|v0\.[89]/);
});

test("Mermaid动态生成的内部文字不参与需求单位匹配", () => {
  const content = iterations.migrateIterations(
    "# 页面\n\n```mermaid\nflowchart TD\nA-->B\n```\n\n【v0.9 新增】新需求\n\n旧需求\n",
  );
  const dom = new JSDOM(`<article>${markdownToHtml(content)}</article>`);
  const root = dom.window.document.querySelector("article");
  root.querySelector("figure").innerHTML =
    "<svg><foreignObject><p>图表标签</p></foreignObject></svg>";
  iterations.paintIterations(root, content, "v0.9");
  const paragraphs = [...root.children].filter((node) => node.tagName === "P");
  assert.equal(paragraphs[0].dataset.prdIteration, "selected");
  assert.equal(paragraphs[1].dataset.prdIteration, "other");
  assert.equal(
    root.querySelector("figure p").hasAttribute("data-prd-iteration"),
    false,
  );
  dom.window.close();
});

test("单元格边界与语义空格变化必须记录，纯表格对齐不改变归属", () => {
  const original = iterations.migrateIterations(
    "# 表格\n\n| 字段 | 规则 |\n| --- | --- |\n| AB | C |\n",
  );
  const changed = iterations.updateIterations(
    original,
    "# 表格\n\n| 字段 | 规则 |\n| --- | --- |\n| A | BC |\n",
    "v0.9",
  );
  const data = iterations.readIterations(changed);
  assert.equal(
    data.owners[iterations.requirementUnits(data.body)[0].key],
    "v0.9",
  );
  assert.notEqual(
    iterations.requirementUnits("a b\n")[0].key,
    iterations.requirementUnits("ab\n")[0].key,
  );
  assert.equal(
    iterations.requirementUnits("| AB | C |\n")[0].key,
    iterations.requirementUnits("| AB     | C   |\n")[0].key,
  );
});

test("Markdown导出含转义竖线的表格仍保持原单元格", () => {
  const content = iterations.migrateIterations(
    "# 表格\n\n| 字段 | 规则 |\n| --- | --- |\n| A | 【v0.9 新增】left \\| right |\n",
  );
  const exported = iterations.exportIterationMarkdown(content, "v0.9");
  assert.ok(exported.includes("| **A** | **left \\| right** |"));
  const dom = new JSDOM(markdownToHtml(exported));
  assert.equal(dom.window.document.querySelectorAll("tbody td").length, 2);
  assert.equal(
    dom.window.document.querySelectorAll("tbody td")[1].textContent,
    "left | right",
  );
  dom.window.close();
});

// 未登记或指纹失效的正文必须有基线归属，已有明确归属继续保留。
test("缺失归属统一补为v0.8，保留有效版本及正文", () => {
  const body = "# 页面\n\n旧需求\n\n新需求\n";
  const units = iterations.requirementUnits(body);
  const content = `<!-- page-prd-iterations ${JSON.stringify({ iterations: ["v0.9"], owners: { [units[1].key]: "v0.9", stale: "v0.9" } })} -->\n\n${body}`;
  const data = iterations.readIterations(content);
  assert.equal(data.body, body);
  assert.deepEqual(data.iterations, ["v0.8", "v0.9"]);
  assert.equal(data.owners[units[0].key], "v0.8");
  assert.equal(data.owners[units[1].key], "v0.9");
  const plain = iterations.readIterations(body);
  assert.deepEqual(plain.iterations, ["v0.8"]);
  assert.ok(units.every((unit) => plain.owners[unit.key] === "v0.8"));
  assert.match(
    iterations.exportIterationMarkdown(content, "v0.8"),
    /\*\*旧需求\*\*/,
  );
});

test("主动加粗将已有需求归当前迭代，原有加粗不转移归属", () => {
  const initial = iterations.updateIterations(
    "",
    "旧内容\n\n**原有强调**\n",
    "v0.8",
  );
  const updated = iterations.updateIterations(
    initial,
    "**旧内容**\n\n**原有强调**\n",
    "v0.9",
  );
  const data = iterations.readIterations(updated);
  assert.deepEqual(
    iterations.requirementUnits(data.body).map((unit) => data.owners[unit.key]),
    ["v0.9", "v0.8"],
  );
});
