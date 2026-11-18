import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { markdownToHtml, htmlToMarkdown } from "./document.mjs";

const require = createRequire(import.meta.url);
const { JSDOM } = require("jsdom");

test("段落、软换行、列表和表格往返保留", () => {
  const markdown =
    "## 功能说明\n\n第一段\n\n第二段  \n第二行\n\n- 必填\n- **验证码**\n\n| 字段 | 规则 |\n| --- | --- |\n| 手机号 | 11位 |\n";
  const dom = new JSDOM(`<article>${markdownToHtml(markdown)}</article>`);
  const result = htmlToMarkdown(dom.window.document.querySelector("article"));
  assert.match(result, /第一段\n\n第二段 {2}\n第二行/);
  assert.match(result, /- 必填\n- \*\*验证码\*\*/);
  assert.match(result, /\| 手机号 \| 11位 \|/);
  dom.window.close();
});

test("删除线内容渲染和编辑往返均保留", () => {
  const markdown =
    "## 规则\n\n- ~~旧筛选：未提交、待返修独立展示~~\n\n当前筛选：未提交/待返修。\n";
  const dom = new JSDOM(`<article>${markdownToHtml(markdown)}</article>`);
  const root = dom.window.document.querySelector("article");
  try {
    assert.equal(
      root.querySelector("del")?.textContent,
      "旧筛选：未提交、待返修独立展示",
    );
    assert.equal(htmlToMarkdown(root), markdown);
  } finally {
    dom.window.close();
  }
});

test("原生Enter生成的div与br保存为文档换行，图表源码无损", () => {
  const source = "flowchart TD\nA[手机号] --> B[校验]\nB --> C[进入平台]";
  const dom = new JSDOM(
    `<article><p>开始</p><div>新增段落<br>软换行</div>${markdownToHtml("```mermaid\n" + source + "\n```")}</article>`,
  );
  const result = htmlToMarkdown(dom.window.document.querySelector("article"));
  assert.match(result, /开始\n\n新增段落 {2}\n软换行/);
  assert.ok(result.includes("```mermaid\n" + source + "\n```"));
  dom.window.close();
});

test("表格行首尾有空格或制表符时正常渲染，保存重读仍保留两列六行", () => {
  const labels = [
    "可参与项目",
    "可领取任务",
    "可领取标注样本",
    "可领取审核样本",
    "今日已标注样本",
    "今日已审核样本",
  ];
  const markdown = [
    "### 概览统计口径",
    "",
    " | 展示项 | 内容与统计口径 | \t",
    "\t| --- | --- | \t",
    ...labels.map((label) => ` | ${label} | 对应统计说明 | \t`),
    "",
    "表格后的正文。",
  ].join("\n");
  const dom = new JSDOM(`<article>${markdownToHtml(markdown)}</article>`);
  try {
    const root = dom.window.document.querySelector("article");
    assert.equal(root.querySelectorAll("table").length, 1);
    assert.deepEqual(
      [...root.querySelectorAll("th")].map((cell) => cell.textContent),
      ["展示项", "内容与统计口径"],
    );
    assert.deepEqual(
      [...root.querySelectorAll("tbody tr")].map((row) =>
        [...row.querySelectorAll("td")].map((cell) => cell.textContent),
      ),
      labels.map((label) => [label, "对应统计说明"]),
    );
    assert.equal(root.querySelector("p").textContent, "表格后的正文。");
    const saved = htmlToMarkdown(root);
    root.innerHTML = markdownToHtml(saved);
    assert.equal(root.querySelectorAll("table tbody tr").length, 6);
    assert.equal(root.querySelectorAll("td").length, 12);
  } finally {
    dom.window.close();
  }
});

test("文档HTML和链接不可注入执行，未知代码块原样保留", () => {
  const html = markdownToHtml(
    "<script>alert(1)</script>\n\n[链接](javascript:alert)\n\n```other\na < b\n```",
  );
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes('href="javascript:'));
  const dom = new JSDOM(`<article>${html}</article>`);
  assert.ok(
    htmlToMarkdown(dom.window.document.querySelector("article")).includes(
      "```other\na < b\n```",
    ),
  );
  dom.window.close();
});
