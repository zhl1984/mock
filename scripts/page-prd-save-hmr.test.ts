// @vitest-environment node
import {
  mkdtemp,
  mkdir,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { createServer, type HMRPayload, type ViteDevServer } from "vite";
import { describe, expect, it, vi } from "vitest";
import { pagePrdIntegrationPlugin } from "./page-prd-integration";

describe("PRD保存不刷新业务宿主", () => {
  it("正文和修订实际落盘、附件不刷新，业务代码仍正常热更新", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "prd-save-hmr-")));
    const directory = join(root, "designs/prd-review-v1");
    let server: ViteDevServer | undefined;
    try {
      await mkdir(join(directory, "documents/assets"), { recursive: true });
      await writeFile(
        join(directory, "documents/example.md"),
        '<!-- page-prd-iterations {"iterations":["v1"],"owners":{}} -->\n\n# 说明\n\n保存前\n',
      );
      await writeFile(
        join(directory, "manifest.json"),
        JSON.stringify({
          pages: [
            { id: "example", module: "示例", file: "documents/example.md" },
          ],
          revisions: {},
        }),
      );
      // 模拟真实宿主静态导入manifest；修订落盘会沿此依赖链传播刷新。
      const main =
        'import manifest from "./designs/prd-review-v1/manifest.json";\nconsole.log(manifest.pages.length);\n';
      await writeFile(join(root, "main.js"), main);
      await writeFile(
        join(root, "index.html"),
        '<script type="module" src="/main.js"></script>',
      );
      server = await createServer({
        root,
        configFile: false,
        logLevel: "silent",
        plugins: [pagePrdIntegrationPlugin()],
        server: { host: "127.0.0.1", port: 0, open: false },
      });
      await server.listen();
      const base = server.resolvedUrls!.local[0]!;
      await server.transformRequest("/main.js");
      await server.transformRequest("/designs/prd-review-v1/manifest.json");
      const send = vi.spyOn(server.ws, "send");
      // 先验证文件监听已就绪，确保后面的“无刷新”并非监听器尚未启动。
      await setTimeout(250);
      await writeFile(join(root, "main.js"), main + "console.log('ready');\n");
      await vi.waitFor(() => expect(send).toHaveBeenCalled(), {
        timeout: 5000,
      });
      send.mockClear();

      const docUrl = base + "__page-prd/documents/example";
      const before = await (await fetch(docUrl)).json();
      const response = await fetch(docUrl, {
        method: "PUT",
        headers: {
          Origin: "http://127.0.0.1:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: "# 说明\n\n保存后\n",
          version: before.version,
          iteration: "v1",
          editSession: "hmr-regression",
        }),
      });
      expect(response.status).toBe(200);
      const saved = await response.json();
      expect(saved.content).toContain("保存后");
      expect(saved.revisions).toHaveLength(1);
      expect(
        await readFile(join(directory, "documents/example.md"), "utf8"),
      ).toBe(saved.content);
      const manifest = await (
        await fetch(base + "__page-prd/manifest.json")
      ).json();
      expect(manifest.revisions["示例"][0].id).toBe("hmr-regression");

      // HTML新增会触发Vite整页刷新，附件目录也必须与业务监听隔离。
      await writeFile(
        join(directory, "documents/assets/attachment.html"),
        "<p>附件</p>",
      );
      await setTimeout(750);
      const changes = send.mock.calls
        .map(([payload]) => payload as HMRPayload)
        .filter(
          (payload) =>
            payload.type === "update" || payload.type === "full-reload",
        );
      expect(changes).toEqual([]);

      // 修改业务文件作为正向对照，不能靠关闭全项目监听来避免刷新。
      send.mockClear();
      await writeFile(
        join(root, "main.js"),
        main + "console.log('business changed');\n",
      );
      await vi.waitFor(() => expect(send).toHaveBeenCalled(), {
        timeout: 5000,
      });
      expect(
        send.mock.calls.some(
          ([payload]) =>
            typeof payload === "object" && payload.type === "full-reload",
        ),
      ).toBe(true);
    } finally {
      await server?.close();
      // root由本测试在系统临时目录创建，不包含工作区文件。
      await rm(root, { recursive: true, force: true });
    }
  }, 15000);
});
