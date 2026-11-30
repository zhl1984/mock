import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import type { Plugin } from "vite";

/** 将版本库内的 PRD 和已接入的独立工作台原样发布，保留其既有静态地址。 */
export function pagePrdBuildPlugin(): Plugin {
  let root = "";
  let base = "/";
  const workbenches = [
    "designs/vla-workbench-v2/workbench.html",
    "designs/occ-workbench/workbench.html",
  ];
  return {
    name: "page-prd-build",
    configResolved(config) {
      root = config.root;
      base = config.base;
    },
    configureServer(server) {
      // 独立交付页已包含全部脚本，开发时也原样发送，避免内嵌第二个Vite客户端。
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url ?? "").split("?")[0];
        const workbench = workbenches.find(
          (path) => urlPath === `${base}${path}`,
        );
        if (!workbench) return next();
        readFile(join(root, workbench))
          .then((html) => {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            res.end(html);
          })
          .catch(next);
      });
    },
    async generateBundle() {
      const directory = join(root, "prototypes");
      /** 只收集交付 HTML，不把需求文档、备份和临时文件发布到远端。 */
      const collect = async (path: string): Promise<void> => {
        const entries = await readdir(path, { withFileTypes: true });
        for (const entry of entries) {
          const source = join(path, entry.name);
          if (entry.isDirectory()) {
            await collect(source);
          } else if (entry.isFile() && entry.name === "index.html") {
            this.emitFile({
              type: "asset",
              fileName: relative(root, source).split("\\").join("/"),
              source: await readFile(source, "utf8"),
            });
          }
        }
      };
      await collect(directory);
      // 原样发布独立 HTML，避免入口落入 SPA 首页兜底。
      for (const workbench of workbenches) {
        this.emitFile({
          type: "asset",
          fileName: workbench,
          source: await readFile(join(root, workbench)),
        });
      }
    },
  };
}
