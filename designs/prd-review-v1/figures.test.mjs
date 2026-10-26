import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { build } from "esbuild";

/** 只模拟SVG引擎，实际弹窗、按钮和插入时序运行交付代码。 */
async function setup() {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("./figures.mjs", import.meta.url))],
    bundle: true,
    format: "iife",
    globalName: "Figures",
    write: false,
    plugins: [
      {
        name: "mermaid-fixture",
        setup(builder) {
          builder.onResolve({ filter: /vendor\/mermaid/ }, () => ({
            path: "mermaid",
            namespace: "fixture",
          }));
          builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents:
              'export default {initialize(){},async parse(source){if(source.includes("INVALID"))throw new Error("语法错误")},async render(){return {svg:"<svg></svg>"}}}',
          }));
        },
      },
    ],
  });
  const dom = new JSDOM(
    await readFile(new URL("./index.html", import.meta.url), "utf8"),
    { runScripts: "dangerously" },
  );
  const d = dom.window.document;
  dom.window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  dom.window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new dom.window.Event("close"));
  };
  d.querySelector("#prd-panel").hidden = false;
  dom.window.eval(bundle.outputFiles[0].text);
  return { dom, d };
}

test("插入图表前先关闭模态弹窗，避免正文inert导致静默插入失败", async () => {
  const { dom, d } = await setup();
  let inserted = "";
  try {
    dom.window.Figures.mountFigures({
      editable: () => true,
      rememberSelection() {},
      changed() {},
      toast() {},
      insert(html) {
        assert.equal(d.querySelector("#diagram-dialog").open, false);
        inserted = html;
      },
    });
    d.querySelector("#insert-flow").click();
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(d.querySelector("#diagram-save").disabled, false);
    d.querySelector("#diagram-save").click();
    assert.match(inserted, /data-language="mermaid"/);
    assert.equal(d.querySelector("#diagram-dialog").open, false);
  } finally {
    dom.window.close();
  }
});

test("实时预览语法错误时禁止应用且保留源码供修改", async () => {
  const { dom, d } = await setup();
  try {
    dom.window.Figures.mountFigures({
      editable: () => true,
      rememberSelection() {},
      changed() {},
      toast() {},
      insert() {
        assert.fail("错误语法不应插入");
      },
    });
    d.querySelector("#insert-flow").click();
    await new Promise((resolve) => setTimeout(resolve, 15));
    d.querySelector("#diagram-source").value = "INVALID";
    d.querySelector("#diagram-source").dispatchEvent(
      new dom.window.Event("input"),
    );
    assert.equal(d.querySelector("#diagram-save").disabled, true);
    await new Promise((resolve) => setTimeout(resolve, 380));
    assert.equal(d.querySelector("#diagram-save").disabled, true);
    assert.match(d.querySelector("#diagram-error").textContent, /语法错误/);
    assert.equal(d.querySelector("#diagram-source").value, "INVALID");
    d.querySelector("#diagram-dialog").close();
  } finally {
    dom.window.close();
  }
});
