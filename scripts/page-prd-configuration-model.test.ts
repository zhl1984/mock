// @vitest-environment node
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { findPage } from "../designs/prd-review-v1/state.mjs";

interface PrdPage {
  id: string;
  name: string;
  path: string;
  parent: string | null;
  module: string;
  file: string;
}
interface PrdManifest {
  pages: PrdPage[];
  revisions: Record<string, unknown[]>;
}

describe("配置与模型正式PRD", () => {
  it.each([
    ["label", "标签模版", "label-management"],
    ["quality-plan", "质检方案", "quality-plan"],
    ["model", "模型管理", "model-config"],
  ])("%s 四页独立、目录归属正确且不新增修订", async (prefix, module, path) => {
    const manifest: PrdManifest = JSON.parse(
      await readFile("designs/prd-review-v1/manifest.json", "utf8"),
    );
    const pages = manifest.pages.filter((page) => page.module === module);
    expect(pages.map((page) => [page.id, page.parent])).toEqual([
      [`${prefix}-list`, null],
      [`${prefix}-create`, `${prefix}-list`],
      [`${prefix}-detail`, `${prefix}-list`],
      [`${prefix}-edit`, `${prefix}-list`],
    ]);
    expect(findPage(manifest.pages, `/${path}/create`)?.id).toBe(
      `${prefix}-create`,
    );
    expect(findPage(manifest.pages, `/${path}/123/edit?from=list`)?.id).toBe(
      `${prefix}-edit`,
    );
    for (const page of pages) {
      const content = await readFile(
        `designs/prd-review-v1/${page.file}`,
        "utf8",
      );
      expect(content.match(/^## .+$/gm)).toEqual([
        "## 功能说明",
        "## 交互逻辑",
        "## 规则与限制",
      ]);
      expect(content).not.toMatch(
        /^## .*?(原型图|背景与目标|文档基本信息|修订记录)/m,
      );
    }
    expect(manifest.revisions[module]).toEqual([]);
  });

  it("保留旧版业务规则并明确未接入能力，避免文档冒充实现", async () => {
    const folder = "designs/prd-review-v1/documents/";
    const label = await readFile(folder + "label-edit.md", "utf8");
    for (const term of [
      "进行中",
      "重名",
      "默认值",
      "全局标签",
      "JSON 内容格式不正确",
      "同一个模型标签不能重复匹配",
      "骨骼点",
      "第一枚",
      "待补齐",
    ])
      expect(label).toContain(term);
    const quality = await readFile(folder + "quality-plan-create.md", "utf8");
    for (const term of [
      "原人复审",
      "团队复审",
      "1～100",
      "同一质量方案内的层级名称不能重复",
      "二次确认",
      "节点2",
      "复制节点",
    ])
      expect(quality).toContain(term);
    const model = await readFile(folder + "model-create.md", "utf8");
    for (const term of [
      "默认关闭",
      "未进入创建请求协议",
      "2D图像设计器",
      "CT设计器",
      "3D点云设计器",
      "请选择关联设计器",
      "HTTP_JSON",
    ])
      expect(model).toContain(term);
    expect(await readFile(folder + "quality-plan-list.md", "utf8")).toContain(
      "固定映射",
    );
    expect(await readFile(folder + "model-detail.md", "utf8")).toContain(
      "当前初始化为空",
    );
  });
});
