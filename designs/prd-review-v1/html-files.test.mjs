import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { Buffer } from "node:buffer";
import { createRequire } from "node:module";
import { createReviewServer } from "./server.mjs";
const { JSDOM } = createRequire(import.meta.url)("jsdom");

/** 直接驱动真实HTTP处理器，避免测试依赖本机端口及业务服务器。 */
async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), "prd-html-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const server = createReviewServer(directory, ["login"]);
  const request = (url, body = "", headers = {}, method = "POST") =>
    new Promise((resolve) => {
      const req = new PassThrough();
      req.url = url;
      req.method = method;
      req.headers = {
        origin: "http://127.0.0.1:3000",
        "content-type": "text/html",
        "x-file-name": encodeURIComponent("中文页面.html"),
        ...headers,
      };
      const res = {
        writeHead(status, headers) {
          this.status = status;
          this.headers = headers;
        },
        end(body) {
          resolve({ status: this.status, headers: this.headers, body });
        },
      };
      server.emit("request", req, res);
      req.end(body);
    });
  return { directory, request };
}

test("HTML上传生成可访问的隔离链接，原样保留正文且同内容复用", async (t) => {
  const { directory, request } = await fixture(t);
  const html =
    '<!doctype html><html><head><style>h1{color:red}</style></head><body><h1>流程图</h1><script>parent.location="/"</script><img onerror="alert(1)" src="data:image/png;base64,abc"></body></html>';
  const result = await request("/html-files", html);
  assert.equal(result.status, 201);
  const { url } = JSON.parse(result.body);
  assert.match(url, /^\.\/assets\/html\/[a-f0-9]{64}\.html$/);
  const output = await request("/__prd-review/" + url.slice(2), "", {}, "GET");
  assert.equal(output.status, 200);
  assert.match(output.headers["Content-Type"], /^text\/html/);
  const dom = new JSDOM(String(output.body));
  const frame = dom.window.document.querySelector("iframe");
  assert.equal(frame.getAttribute("sandbox"), "");
  assert.equal(frame.getAttribute("srcdoc"), html);
  assert.equal(dom.window.document.querySelectorAll("script").length, 0);
  assert.match(
    dom.window.document.querySelector(
      'meta[http-equiv="Content-Security-Policy"]',
    ).content,
    /script-src 'none'/,
  );
  assert.equal(
    await readFile(join(directory, url.slice(2)), "utf8"),
    String(output.body),
  );
  assert.equal(JSON.parse((await request("/html-files", html)).body).url, url);
  assert.equal((await readdir(join(directory, "assets/html"))).length, 1);
  dom.window.close();
});

test("拒绝非法来源、文件类型、UTF-8、空文件及超过20MiB的文件", async (t) => {
  const { request } = await fixture(t);
  const html = "<!doctype html><h1>正文</h1>";
  assert.equal(
    (await request("/html-files", html, { origin: "https://other.test" }))
      .status,
    403,
  );
  assert.equal(
    (await request("/html-files", html, { "x-file-name": "file.zip" })).status,
    400,
  );
  assert.equal(
    (await request("/html-files", html, { "x-file-name": "..%2Ffile.html" }))
      .status,
    400,
  );
  assert.equal((await request("/html-files", "")).status, 400);
  assert.equal((await request("/html-files", "plain text")).status, 400);
  assert.equal(
    (await request("/html-files", Buffer.from([0xff, 0xfe, 0x80]))).status,
    400,
  );
  assert.equal(
    (await request("/html-files", Buffer.alloc(20 * 1024 * 1024 + 1, 65)))
      .status,
    413,
  );
  assert.equal((await request("/html-files", "", {}, "GET")).status, 405);
  assert.equal(
    (await request("/__prd-review/assets/html/name.html", "", {}, "GET"))
      .status,
    404,
  );
});
