import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import type { Plugin } from "vite";

/** 将版本库内的 PRD 和已接入的独立工作台原样发布，保留其既有静态地址。 */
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
      // VLA交付页已内嵌全部图像、点云与脚本，单独发布可避免落入SPA首页兜底。
      const workbench = "designs/vla-workbench-v2/驾驶 VLA 数据标注工作台.html";
      this.emitFile({
        type: "asset",
        fileName: workbench,
        source: await readFile(join(root, workbench)),
      });
    },
  };
}
