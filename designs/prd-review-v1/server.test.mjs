import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createReviewServer } from "./server.mjs";
import { PassThrough } from "node:stream";

test("仅登记文档可读写，旧版本冲突拒绝且不覆盖文件", async () => {
  const directory = await mkdtemp(join(tmpdir(), "prd-save-"));
  await writeFile(join(directory, "login.md"), "# 登录\n");
  const server = createReviewServer(directory, ["login"]);
  const base = "http://localhost";
  // 直接驱动Node HTTP处理器，覆盖真实流读取与文件落盘，不依赖沙箱端口权限。
  const fetch = (url, options = {}) =>
    new Promise((resolve) => {
      const req = new PassThrough();
      req.url = new URL(url).pathname;
      req.method = options.method || "GET";
      req.headers = Object.fromEntries(
        Object.entries(options.headers || {}).map(([key, value]) => [
          key.toLowerCase(),
          value,
        ]),
      );
      const res = {
        headersSent: false,
        status: 200,
        responseHeaders: {},
        writeHead(status, headers = {}) {
          this.status = status;
          this.responseHeaders = Object.fromEntries(
            Object.entries(headers).map(([key, value]) => [
              key.toLowerCase(),
              value,
            ]),
          );
          this.headersSent = true;
        },
        end(body) {
          resolve({
            status: this.status,
            json: async () => JSON.parse(String(body)),
            headers: { get: (key) => this.responseHeaders[key] },
          });
        },
      };
      server.emit("request", req, res);
      req.end(options.body || "");
    });
  try {
    const original = await (await fetch(base + "/documents/login")).json();
    const save = (version, content = "# 登录\n\n新增段落\n") =>
      fetch(base + "/documents/login", {
        method: "PUT",
        headers: {
          Origin: "http://127.0.0.1:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ version, content }),
      });
    const result = await save(original.version);
    assert.equal(result.status, 200);
    assert.equal(
      await readFile(join(directory, "login.md"), "utf8"),
      "# 登录\n\n新增段落\n",
    );
    assert.equal((await save(original.version, "旧内容")).status, 409);
    assert.equal((await fetch(base + "/documents/unknown")).status, 404);
    assert.equal(
      (
        await fetch(base + "/documents/login", {
          method: "PUT",
          headers: {
            Origin: "https://untrusted.test",
            "Content-Type": "application/json",
          },
          body: "{}",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(base + "/documents/login", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        })
      ).status,
      403,
    );
    const image = await fetch(base + "/images", {
      method: "POST",
      headers: {
        Origin: "http://127.0.0.1:4311",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "image/png",
        data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR3sAAAAASUVORK5CYII=",
      }),
    });
    assert.equal(image.status, 201);
    const savedImage = await image.json();
    assert.match(savedImage.url, /^\.\/assets\/uploads\/[a-f0-9]+\.png$/);
    const output = await fetch(
      base + "/__prd-review/" + savedImage.url.slice(2),
    );
    assert.equal(output.status, 200);
    assert.equal(output.headers.get("content-type"), "image/png");
    const unsafe = await fetch(base + "/images", {
      method: "POST",
      headers: {
        Origin: "http://127.0.0.1:4311",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "image/svg+xml",
        data: Buffer.from('<svg onload="alert(1)"></svg>').toString("base64"),
      }),
    });
    assert.equal(unsafe.status, 400);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
