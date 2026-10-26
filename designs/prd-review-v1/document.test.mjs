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
