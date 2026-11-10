import { Buffer } from "node:buffer";
import { URL } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createReviewServer } from "../assets/integration-source/designs/prd-review-v1/server.mjs";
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

/** 用真实流和临时文件验证修订事务，不需要监听端口。 */
async function revisionFixture(t) {
  const directory = await mkdtemp(join(tmpdir(), "prd-revisions-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const { updateIterations } = await import(
    "../assets/integration-source/designs/prd-review-v1/iterations.mjs"
  );
  const initial = updateIterations(
    "",
    "# 登录\n\n- 保留规则\n- 删除规则\n",
    "v0.8",
  );
  const content = updateIterations(
    initial,
    "# 登录\n\n- 保留规则\n- 删除规则\n",
    "v0.9",
  );
  const path = join(directory, "login.md"),
    manifestPath = join(directory, "manifest.json");
  const historic = { id: "historic", date: "2020-01-01", content: "旧修订" };
  const manifest = {
    pages: [
      { id: "login", module: "登录" },
      { id: "other", module: "其他" },
    ],
    revisions: { 登录: [historic], 其他: [{ content: "保留" }] },
    extra: true,
  };
  await writeFile(path, content);
  await writeFile(manifestPath, JSON.stringify(manifest));
  const server = createReviewServer(directory, ["login"], undefined, {
    manifestPath,
  });
  /** 每次请求通过当前哈希模拟浏览器自动保存。 */
  const request = (method, data) =>
    new Promise((resolve) => {
      const req = new PassThrough();
      req.url = "/documents/login";
      req.method = method;
      req.headers = { origin: "http://127.0.0.1:3000" };
      let status;
      server.emit("request", req, {
        writeHead(code) {
          status = code;
        },
        end(body) {
          resolve({ status, ...JSON.parse(body) });
        },
      });
      req.end(data ? JSON.stringify(data) : "");
    });
  /** 始终使用服务端返回的实际正文和哈希作为下一次编辑基础。 */
  const save = async (
    body,
    session = "round-1",
    iteration = "v0.9",
    forged,
  ) => {
    const current = await request("GET");
    return request("PUT", {
      content: forged ?? updateIterations(current.content, body, iteration),
      version: current.version,
      iteration,
      editSession: session,
    });
  };
  return {
    directory,
    path,
    manifestPath,
    manifest,
    content,
    historic,
    request,
    save,
    read: async () => JSON.parse(await readFile(manifestPath, "utf8")),
  };
}

test("同轮自动保存聚合删除摘要，恢复基线仅撤销新修订并保留完整历史", async (t) => {
  const f = await revisionFixture(t);
  const body = "# 登录\n\n- 保留规则\n";
  assert.equal((await f.save(body)).status, 200);
  let saved = await f.read();
  assert.equal(saved.revisions.登录.length, 2);
  assert.deepEqual(saved.revisions.登录[0], f.historic);
  assert.match(saved.revisions.登录[1].content, /删除.*删除规则/s);
  assert.equal(saved.revisions.登录[1].version, "v0.9");
  assert.equal(saved.revisions.登录[1].pageId, "login");
  assert.match(saved.revisions.登录[1].date, /^\d{4}-\d{2}-\d{2}$/);
  await f.save(body + "- 新增规则\n");
  saved = await f.read();
  assert.equal(saved.revisions.登录.length, 2);
  assert.match(saved.revisions.登录[1].content, /新增规则/);
  await f.save("# 登录\n\n- 保留规则\n- 删除规则\n");
  assert.deepEqual(await f.read(), f.manifest);
  assert.equal(await readFile(f.path, "utf8"), f.content);
});

test("无变化和格式重排不建修订；拒绝未知迭代并重新计算伪造归属", async (t) => {
  const f = await revisionFixture(t);
  await f.save("# 登录\n\n- 删除规则\n- **保留规则**\n");
  assert.deepEqual(await f.read(), f.manifest);
  assert.equal((await f.save("恶意正文", "round-2", "v99")).status, 400);
  const forged =
    '<!-- page-prd-iterations {"iterations":["v99"],"owners":{}} -->\n\n- 新规则\n';
  const result = await f.save("- 新规则\n", "round-2", "v0.9", forged);
  assert.equal(result.status, 200);
  assert.doesNotMatch(result.content, /v99/);
  assert.deepEqual((await f.read()).revisions.其他, f.manifest.revisions.其他);
});

test("manifest替换失败时正文和历史保持且队列仍可重试", async (t) => {
  const f = await revisionFixture(t);
  const { mkdir } = await import("node:fs/promises");
  await mkdir(f.manifestPath + ".tmp");
  const result = await f.save("- 新规则\n");
  assert.equal(result.status, 500);
  assert.equal(await readFile(f.path, "utf8"), f.content);
  assert.deepEqual(await f.read(), f.manifest);
  await rm(f.manifestPath + ".tmp", { recursive: true });
  assert.equal((await f.save("- 新规则\n")).status, 200);
});

test("不同轮次各建一条修订，并发旧哈希仅能成功一次", async (t) => {
  const f = await revisionFixture(t);
  const first = await f.save("- 第一轮\n", "first");
  assert.equal(first.status, 200);
  assert.equal((await f.save("- 第二轮\n", "second")).status, 200);
  const snapshot = await f.request("GET");
  const payload = {
    content: "- 并发保存\n",
    version: snapshot.version,
    iteration: "v0.9",
    editSession: "third",
  };
  const responses = await Promise.all([
    f.request("PUT", payload),
    f.request("PUT", payload),
  ]);
  assert.deepEqual(responses.map((item) => item.status).sort(), [200, 409]);
  assert.equal((await f.read()).revisions.登录.length, 4);
  assert.equal((await f.save("- 过期会话\n", "first")).status, 409);
});

test("已存在的历史会话ID不能被覆盖，正文写入失败不改变manifest", async (t) => {
  const f = await revisionFixture(t);
  const manifest = await f.read();
  manifest.revisions.登录[0].pageId = "login";
  await writeFile(f.manifestPath, JSON.stringify(manifest));
  assert.equal((await f.save("- 覆盖历史\n", "historic")).status, 409);
  const { mkdir } = await import("node:fs/promises");
  await mkdir(f.path + ".tmp");
  assert.equal((await f.save("- 正文写入失败\n")).status, 500);
  assert.equal(await readFile(f.path, "utf8"), f.content);
  assert.deepEqual(await f.read(), manifest);
});

test("只修改章节标题也记录本轮差异", async (t) => {
  const f = await revisionFixture(t);
  assert.equal(
    (await f.save("# 新登录标题\n\n- 保留规则\n- 删除规则\n")).status,
    200,
  );
  const records = (await f.read()).revisions.登录;
  assert.equal(records.length, 2);
  assert.match(records[1].content, /新登录标题/);
});

test("表头修改留修订但不参与正文高亮，恢复表头后撤回本轮记录", async (t) => {
  const f = await revisionFixture(t);
  const { updateIterations } = await import(
    "../assets/integration-source/designs/prd-review-v1/iterations.mjs"
  );
  const body = "# 登录\n\n| 原字段 | 说明 |\n| --- | --- |\n| 保留 | 内容 |\n";
  await writeFile(f.path, updateIterations(f.content, body, "v0.8"));
  assert.equal((await f.save(body.replace("原字段", "新字段"))).status, 200);
  let records = (await f.read()).revisions.登录;
  assert.equal(records.length, 2);
  assert.match(records[1].content, /新字段/);
  assert.equal((await f.save(body)).status, 200);
  records = (await f.read()).revisions.登录;
  assert.deepEqual(records, [f.historic]);
});

test("主动加粗的归属经服务端保存及同轮后续保存保留", async (t) => {
  const f = await revisionFixture(t);
  const current = await f.request("GET");
  const { readIterations, requirementUnits } = await import(
    "../assets/integration-source/designs/prd-review-v1/iterations.mjs"
  );
  const body = readIterations(current.content).body;
  const updated = body.replace("保留规则", "**保留规则**");
  const first = await f.save(updated);
  assert.equal(first.status, 200);
  const again = await f.save(updated);
  assert.equal(again.status, 200);
  const saved = readIterations((await f.request("GET")).content);
  const unit = requirementUnits(saved.body).find((unit) =>
    unit.text.includes("保留规则"),
  );
  assert.equal(saved.owners[unit.key], "v0.9");
});

test("修订编辑保留内部字段并拒绝旧历史覆盖", async (t) => {
  const f = await revisionFixture(t);
  const server = createReviewServer(f.directory, ["login"], undefined, {
    manifestPath: f.manifestPath,
  });
  const request = (data) =>
    new Promise((resolve) => {
      const req = new PassThrough();
      req.url = "/revisions";
      req.method = "PUT";
      req.headers = { origin: "http://127.0.0.1:3000" };
      let status;
      server.emit("request", req, {
        writeHead(code) {
          status = code;
        },
        end(body) {
          resolve({ status, ...JSON.parse(body) });
        },
      });
      req.end(JSON.stringify(data));
    });
  const previous = f.manifest.revisions.登录;
  const payload = {
    module: "登录",
    previous,
    index: 0,
    date: "2026-11-10",
    version: "v0.8",
    content: "修正后的记录",
  };
  assert.equal((await request(payload)).status, 200);
  const saved = await f.read();
  assert.equal(saved.revisions.登录[0].id, "historic");
  assert.equal(saved.revisions.登录[0].content, "修正后的记录");
  assert.deepEqual(saved.revisions.其他, f.manifest.revisions.其他);
  assert.equal((await request(payload)).status, 409);
  assert.equal(await readFile(f.path, "utf8"), f.content);
});
