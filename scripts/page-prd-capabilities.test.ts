// @vitest-environment node
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createReviewServer } from "../designs/prd-review-v1/server.mjs";

/** 用临时文件和真实请求验证写入，不修改设计器正文或真实修订。 */
async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), "prd-capabilities-"));
  const manifestPath = join(directory, "manifest.json");
  const original = {
    pages: [{ id: "designer", module: "设计器" }],
    revisions: {
      设计器: [
        {
          id: "kept-id",
          date: "2026-11-10",
          version: "V1.0",
          content: "原记录",
          pageIds: ["designer"],
          extra: true,
        },
      ],
      其他: [{ content: "保持其他模块" }],
    },
  };
  await writeFile(manifestPath, JSON.stringify(original));
  await writeFile(join(directory, "designer.md"), "# 保持正文\n");
  const server = createReviewServer(directory, ["designer"], undefined, {
    manifestPath,
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("测试服务未就绪");
  const request = (
    path: string,
    body?: BodyInit,
    headers: Record<string, string> = {},
    method = "POST",
  ) =>
    fetch(`http://127.0.0.1:${address.port}${path}`, {
      method,
      headers: { Origin: "http://127.0.0.1:3000", ...headers },
      body,
    });
  return {
    directory,
    manifestPath,
    original,
    request,
    async close() {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      // directory 是本测试在系统临时目录直接创建的绝对路径。
      await rm(directory, { recursive: true, force: true });
    },
  };
}

describe("新版 PRD 附件与修订能力", () => {
  it("HTML按内容复用、隔离脚本并可读取，拒绝非法输入且不改正文", async () => {
    const f = await fixture();
    try {
      const headers = { "X-File-Name": encodeURIComponent("原型.html") };
      const html = '<h1>原型</h1><script>parent.location="/"</script>';
      const response = await f.request("/html-files", html, headers);
      expect(response.status).toBe(201);
      const { url } = await response.json();
      expect(url).toMatch(/^\.\/assets\/html\/[a-f0-9]{64}\.html$/);
      const output = await f.request(
        "/__prd-review/" + url.slice(2),
        undefined,
        {},
        "GET",
      );
      expect(output.status).toBe(200);
      expect(output.headers.get("content-security-policy")).toContain(
        "script-src 'none'",
      );
      const content = await output.text();
      expect(content).toContain('sandbox=""');
      expect(content).toContain("&lt;script&gt;");
      expect(content).not.toContain("<script>");
      expect(
        (await (await f.request("/html-files", html, headers)).json()).url,
      ).toBe(url);
      expect(await readdir(join(f.directory, "assets/html"))).toHaveLength(1);
      for (const [body, extra, status] of [
        [html, { Origin: "https://other.example" }, 403],
        [html, { "X-File-Name": "file.zip" }, 400],
        [html, { "X-File-Name": "..%2Ffile.html" }, 400],
        ["", {}, 400],
        [new Uint8Array([255, 254, 128]), {}, 400],
        [new Uint8Array(20 * 1024 * 1024 + 1), {}, 413],
      ] as const) {
        expect(
          (await f.request("/html-files", body, { ...headers, ...extra }))
            .status,
        ).toBe(status);
      }
      expect(await readFile(join(f.directory, "designer.md"), "utf8")).toBe(
        "# 保持正文\n",
      );
    } finally {
      await f.close();
    }
  });

  it("原位编辑保留内部字段，校验日期与完整历史，拒绝并发覆盖", async () => {
    const f = await fixture();
    const payload = {
      module: "设计器",
      previous: f.original.revisions.设计器,
      index: 0,
      date: "2026-11-11",
      version: "V1.0",
      content: "修订更正",
    };
    const save = (data: typeof payload, headers = {}) =>
      f.request(
        "/revisions",
        JSON.stringify(data),
        { "Content-Type": "application/json", ...headers },
        "PUT",
      );
    try {
      expect((await save({ ...payload, date: "2026-02-30" })).status).toBe(400);
      expect(
        (await save(payload, { Origin: "https://other.example" })).status,
      ).toBe(403);
      const results = await Promise.all([save(payload), save(payload)]);
      expect(results.map((response) => response.status).sort()).toEqual([
        200, 409,
      ]);
      const saved = JSON.parse(await readFile(f.manifestPath, "utf8"));
      expect(saved.revisions.设计器).toEqual([
        {
          ...payload.previous[0],
          date: payload.date,
          content: payload.content,
        },
      ]);
      expect(saved.revisions.其他).toEqual(f.original.revisions.其他);
      expect(saved.pages).toEqual(f.original.pages);
      expect(await readFile(join(f.directory, "designer.md"), "utf8")).toBe(
        "# 保持正文\n",
      );
    } finally {
      await f.close();
    }
  });
});
