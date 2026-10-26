import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import type { Plugin } from "vite";

/** 将版本库内的 PRD 查看文件原样纳入构建，与真实页面同源部署。 */
export function pagePrdBuildPlugin(): Plugin {
  let root = "";
  return {
    name: "page-prd-build",
    apply: "build",
    configResolved(config) {
      root = config.root;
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
    },
  };
}
