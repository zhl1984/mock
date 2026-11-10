import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { TextEncoder } from "node:util";
import { setImmediate } from "node:timers/promises";
const { JSDOM } = createRequire(import.meta.url)("jsdom");
const url = "./assets/html/" + "a".repeat(64) + ".html";

/** 挂载真实上传事件，验证异步页面切换与剪贴板交互。 */
async function fixture(t, fetcher) {
  const { mountHtmlFiles } = await import("./attachments.mjs");
  const dom = new JSDOM(
    '<button id="insert-html"></button><input id="html-file" type="file"><dialog id="html-link-dialog"><textarea id="html-link"></textarea><button id="copy-html-link"></button></dialog>',
    { url: "http://127.0.0.1:3000/review/__page-prd/index.html" },
  );
  const previous = { document: globalThis.document, fetch: globalThis.fetch };
  globalThis.document = dom.window.document;
  globalThis.fetch = fetcher;
  t.after(() => {
    globalThis.document = previous.document;
    globalThis.fetch = previous.fetch;
    dom.window.close();
  });
  const $ = (id) => dom.window.document.getElementById(id);
  $("html-link-dialog").showModal = () => {
    $("html-link-dialog").open = true;
  };
  const inserted = [],
    messages = [];
  let page = "login",
    editable = true;
  mountHtmlFiles({
    editable: () => editable,
    identity: () => page,
    rememberSelection() {},
    insert: (html) => inserted.push(html),
    toast: (message) => messages.push(message),
    endpoint: "/review/__page-prd/html-files",
  });
  const choose = async (
    file = {
      name: "页面.html",
      size: 20,
      arrayBuffer: async () => new TextEncoder().encode("<h1>正文</h1>").buffer,
    },
  ) => {
    Object.defineProperty($("html-file"), "files", {
      configurable: true,
      value: [file],
    });
    $("html-file").dispatchEvent(new dom.window.Event("change"));
    await setImmediate();
  };
  return {
    $,
    dom,
    choose,
    inserted,
    messages,
    setPage: (id) => {
      page = id;
    },
    setEditable: (value) => {
      editable = value;
    },
  };
}

test("上传自动插入相对链接，复制带部署base的完整访问地址", async (t) => {
  let call;
  const f = await fixture(t, async (...args) => {
    call = args;
    return { ok: true, json: async () => ({ url }) };
  });
  await f.choose();
  assert.equal(call[0], "/review/__page-prd/html-files");
  assert.match(f.inserted[0], /href="\.\/assets\/html\/[a-f0-9]{64}\.html"/);
  assert.match(f.inserted[0], /target="_blank"/);
  assert.equal(f.$("html-link-dialog").open, true);
  const full = "http://127.0.0.1:3000/review/__page-prd/" + url.slice(2);
  let copied;
  Object.defineProperty(f.dom.window.navigator, "clipboard", {
    value: {
      writeText: async (value) => {
        copied = value;
      },
    },
  });
  f.$("copy-html-link").click();
  await setImmediate();
  assert.equal(copied, full);
});

test("上传期间禁止重复提交，切页后的迟到结果不写入其他文档", async (t) => {
  let finish,
    calls = 0;
  const f = await fixture(t, () => {
    calls++;
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  await f.choose();
  assert.equal(f.$("insert-html").disabled, true);
  await f.choose();
  assert.equal(calls, 1);
  f.setPage("other");
  finish({ ok: true, json: async () => ({ url }) });
  await setImmediate();
  assert.equal(f.inserted.length, 0);
  assert.equal(f.$("insert-html").disabled, false);
  assert.match(f.messages.at(-1), /切换/);
});

test("无编辑权限、超大文件、非法扩展名和上传错误均不修改正文", async (t) => {
  let calls = 0;
  const f = await fixture(t, async () => {
    calls++;
    return { ok: false, json: async () => ({ message: "写入失败" }) };
  });
  f.setEditable(false);
  await f.choose();
  assert.equal(calls, 0);
  f.setEditable(true);
  await f.choose({ name: "x.html", size: 20 * 1024 * 1024 + 1 });
  await f.choose({ name: "x.zip", size: 10 });
  assert.equal(calls, 0);
  await f.choose();
  assert.equal(calls, 1);
  assert.equal(f.inserted.length, 0);
  assert.equal(f.messages.at(-1), "写入失败");
});
