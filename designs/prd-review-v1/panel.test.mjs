import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { build } from "esbuild";
import { migrateIterations } from "./iterations.mjs";

/** 运行实际面板及文件保存代码；jsdom没有SVG布局，图表渲染由真实浏览器验收。 */
async function render(options = {}) {
  const root = new URL("./", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", root)));
  const login = options.splitLogin
    ? await readFile(new URL("documents/login.md", root), "utf8")
    : null;
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("app.mjs", root))],
    bundle: true,
    format: "esm",
    write: false,
    plugins: [
      {
        name: "jsdom-figures",
        setup(builder) {
          builder.onResolve({ filter: /\/figures\.mjs$/ }, () => ({
            path: "figures",
            namespace: "test",
          }));
          builder.onLoad({ filter: /.*/, namespace: "test" }, () => ({
            contents:
              "export function mountFigures(){return {clear(){}}} export async function paintFigures(){}",
          }));
        },
      },
    ],
  });
  const saves = [];
  if (options.published) manifest.runtime = { editable: false };
  const dom = new JSDOM(await readFile(new URL("index.html", root), "utf8"), {
    url: "http://127.0.0.1:4311/__prd-review/index.html",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse(window) {
      window.fetch = async (url, options) => {
        if (url === "./manifest.json") return { json: async () => manifest };
        const id = String(url).split("/").at(-1);
        if (options?.method === "PUT") {
          saves.push(JSON.parse(options.body));
          return { ok: true, json: async () => ({ version: "v1" }) };
        }
        return {
          ok: true,
          json: async () => ({
            content:
              (id === "login" && login) ||
              migrateIterations(
                "# " +
                  id +
                  " PRD\n\n## 功能说明\n\n示例正文\n\n- 【v0.9 新增】新版内容\n",
              ),
            version: "v0",
          }),
        };
      };
    },
  });
  dom.window.eval(
    "(async()=>{" +
      bundle.outputFiles[0].text +
      ";window.ready=true})().catch(error=>window.bootError=error)",
  );
  for (let i = 0; i < 30 && !dom.window.ready && !dom.window.bootError; i++)
    await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(dom.window.bootError, undefined);
  assert.equal(dom.window.ready, true);
  return { dom, saves };
}

test("默认仅业务页和PRD入口；展开只显示当前功能，收起隐藏评论及选文工具", async () => {
  const { dom } = await render();
  const d = dom.window.document;
  try {
    assert.equal(d.querySelector("#prd-panel").hidden, true);
    assert.equal(d.querySelector("#open-panel").hidden, false);
    assert.equal(d.querySelector("#review-panel").hidden, true);
    d.querySelector("#open-panel").click();
    assert.equal(d.querySelector("#prd-panel").hidden, false);
    assert.deepEqual(
      [...d.querySelectorAll("[data-page]")].map((el) => el.dataset.page),
      ["login"],
    );
    d.querySelector("#comments-toggle").click();
    assert.equal(d.querySelector("#review-panel").hidden, false);
    d.querySelector("#collapse").click();
    assert.equal(d.querySelector("#prd-panel").hidden, true);
    assert.equal(d.querySelector("#review-panel").hidden, true);
    assert.equal(d.querySelector("#selection-tools").hidden, true);
    d.querySelector("#open-panel").click();
    assert.equal(d.querySelector("#review-panel").hidden, true);
  } finally {
    dom.window.close();
  }
});

test("原位编辑保持同一正文节点，完成编辑等待保存并不改iframe路由", async () => {
  const { dom, saves } = await render();
  const d = dom.window.document;
  try {
    d.querySelector("#open-panel").click();
    const article = d.querySelector("#document");
    const source = d.querySelector("#page-frame").src;
    d.querySelector("#edit").click();
    assert.equal(article.contentEditable, "true");
    const paragraph = d.createElement("p");
    paragraph.textContent = "新增段落";
    article.append(paragraph);
    article.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    d.querySelector("#edit").click();
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(article.contentEditable, "false");
    assert.equal(d.querySelector("#document"), article);
    assert.match(saves[0].content, /示例正文[\s\S]*新增段落/);
    assert.equal(d.querySelector("#page-frame").src, source);
  } finally {
    dom.window.close();
  }
});

test("真实页面变化限定模块，目录切换不导航，未知页面不借用正文", async () => {
  const { dom } = await render();
  const d = dom.window.document;
  try {
    const frame = d.querySelector("#page-frame");
    frame.contentWindow.history.replaceState(null, "", "/project-management");
    frame.dispatchEvent(new dom.window.Event("load"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    const entries = [...d.querySelectorAll("[data-page]")].map(
      (el) => el.dataset.page,
    );
    const manifest = JSON.parse(
      await readFile(new URL("./manifest.json", import.meta.url)),
    );
    assert.equal(
      entries.length,
      manifest.pages.filter((page) => page.module === "项目管理").length,
    );
    assert.ok(entries.includes("project-list"));
    assert.ok(entries.includes("project-create"));
    assert.ok(!entries.includes("project-embodied-workbench"));
    assert.ok(!entries.includes("project-image-workbench"));
    assert.ok(!entries.includes("dataset-list"));
    d.querySelector('[data-page="project-create"]').click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(frame.contentWindow.location.pathname, "/project-management");
    assert.match(d.querySelector("#file-path").textContent, /project-create/);
    frame.contentWindow.history.replaceState(null, "", "/unknown");
    frame.dispatchEvent(new dom.window.Event("load"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(d.querySelector("#unmatched").hidden, false);
    assert.equal(d.querySelector("#document").hidden, true);
  } finally {
    dom.window.close();
  }
});

test("发布文档强制只读，不能通过评审选项恢复本地写入", async () => {
  const { dom, saves } = await render({ published: true });
  const d = dom.window.document;
  try {
    d.querySelector("#open-panel").click();
    assert.equal(d.querySelector("#edit").disabled, true);
    assert.equal(d.querySelector("#source-open").disabled, true);
    assert.equal(d.querySelector("#review-mode").checked, true);
    assert.equal(d.querySelector("#review-mode").disabled, true);
    assert.equal(d.querySelector("#document").contentEditable, "false");
    assert.equal(saves.length, 0);
  } finally {
    dom.window.close();
  }
});

test("同种详情切换业务对象后恢复文档跟随，不保留之前手选的其他说明", async () => {
  const { dom } = await render();
  const d = dom.window.document;
  try {
    const frame = d.querySelector("#page-frame");
    frame.contentWindow.history.replaceState(
      null,
      "",
      "/project-management/P1",
    );
    frame.dispatchEvent(new dom.window.Event("load"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    d.querySelector('[data-page="project-tasks"]').click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(
      d.querySelector('[aria-current="page"]').dataset.page,
      "project-tasks",
    );
    frame.contentWindow.history.replaceState(
      null,
      "",
      "/project-management/P2",
    );
    frame.dispatchEvent(new dom.window.Event("load"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(
      d.querySelector('[aria-current="page"]').dataset.page,
      "project-edit",
    );
  } finally {
    dom.window.close();
  }
});

test("目录分隔线可调宽，收起恢复和切换章节保持宽度，不改变业务路由", async () => {
  const { dom } = await render();
  const d = dom.window.document;
  try {
    d.querySelector("#open-panel").click();
    const panel = d.querySelector("#prd-panel");
    Object.defineProperty(panel, "clientWidth", { value: 720 });
    const separator = d.querySelector("#directory-resizer");
    assert.ok(separator);
    const before = d
      .querySelector("#directory-panel")
      .getBoundingClientRect().width;
    separator.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", {
        key: "ArrowRight",
        bubbles: true,
      }),
    );
    const width = Number(
      d.querySelector("#directory-panel").style.width.replace("px", ""),
    );
    assert.equal(width, 200);
    assert.ok(width > before);
    d.querySelector("#directory-toggle").click();
    d.querySelector("#directory-toggle").click();
    assert.equal(d.querySelector("#directory-panel").style.width, "200px");
    d.querySelector('[data-page="login"]').click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(d.querySelector("#directory-panel").style.width, "200px");
    assert.equal(d.querySelector('[data-page="login"]').title, "1 登录");
    assert.equal(
      d.querySelector("#page-frame").contentWindow.location.pathname,
      "/login",
    );
    for (let i = 0; i < 30; i++)
      separator.dispatchEvent(
        new dom.window.KeyboardEvent("keydown", {
          key: "ArrowRight",
          bubbles: true,
        }),
      );
    assert.ok(
      Number(
        d.querySelector("#directory-panel").style.width.replace("px", ""),
      ) <= 324,
    );
  } finally {
    dom.window.close();
  }
});

test("登录试点切换独立正文，保留修订入口且不写文件", async () => {
  const { dom, saves } = await render({ splitLogin: true });
  const d = dom.window.document;
  try {
    const picker = d.querySelector("#iteration-select");
    const article = d.querySelector("#document");
    const headings = () =>
      [...article.querySelectorAll("h2")].map((node) => node.textContent);
    const expected = ["一、功能说明", "二、交互逻辑", "三、规则与限制"];
    assert.equal(picker.value, "v0.9");
    assert.deepEqual(headings(), expected);
    assert.match(article.textContent, /多商户登录与切换/);
    assert.doesNotMatch(article.textContent, /切换登录方式/);
    picker.value = "v0.8";
    picker.dispatchEvent(new dom.window.Event("change"));
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.deepEqual(headings(), expected);
    assert.match(article.textContent, /切换登录方式/);
    assert.doesNotMatch(article.textContent, /多商户登录与切换/);
    d.querySelector("#revision-entry").click();
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(d.querySelector("#revisions").hidden, false);
    assert.equal(saves.length, 0);
  } finally {
    dom.window.close();
  }
});

test("迭代默认最新，单选改变正文归属效果，切页恢复最新且不导航业务", async () => {
  const { dom, saves } = await render();
  const d = dom.window.document;
  try {
    const picker = d.querySelector("#iteration-select");
    assert.equal(picker.value, "v0.9");
    assert.equal(d.querySelector("#document p").dataset.prdIteration, "other");
    picker.value = "v0.8";
    picker.dispatchEvent(new dom.window.Event("change"));
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(
      d.querySelector("#document p").dataset.prdIteration,
      "selected",
    );
    assert.equal(d.querySelector("#document li").dataset.prdIteration, "other");
    d.querySelector("#edit").click();
    d.querySelector("#document p").textContent = "修改到旧迭代";
    d.querySelector("#document").dispatchEvent(new dom.window.Event("input"));
    d.querySelector("#edit").click();
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(saves[0].iteration, "v0.8");
    assert.ok(saves[0].editSession);
    const frame = d.querySelector("#page-frame");
    frame.contentWindow.history.replaceState(null, "", "/project-management");
    frame.dispatchEvent(new dom.window.Event("load"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(picker.value, "v0.9");
    assert.equal(
      d.querySelector("#document").textContent.includes("v0.9"),
      false,
    );
  } finally {
    dom.window.close();
  }
});

test("HTML导出保留迭代选择，未渲染图表以源码回退而非永久加载", async () => {
  const { dom } = await render();
  const d = dom.window.document;
  let blob;
  try {
    dom.window.URL.createObjectURL = (value) => {
      blob = value;
      return "blob:export";
    };
    dom.window.URL.revokeObjectURL = () => {};
    dom.window.HTMLAnchorElement.prototype.click = () => {};
    dom.window.Blob = class {
      constructor(parts) {
        this.text = parts.join("");
      }
    };
    const source = d.querySelector("#markdown-source");
    d.querySelector("#source-dialog").showModal = () => {};
    d.querySelector("#source-open").click();
    source.value += "\n```mermaid\nflowchart TD\nA-->B\n```\n";
    d.querySelector("#source-dialog").close = () => {};
    d.querySelector("#source-apply").click();
    d.querySelector("#export-html").click();
    assert.ok(blob.text.includes("迭代版本"));
    assert.ok(!blob.text.includes("图表加载中"));
    assert.ok(blob.text.includes("flowchart TD"));
  } finally {
    dom.window.close();
  }
});
