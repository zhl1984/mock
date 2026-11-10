// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { JSDOM } from "jsdom";
import {
  readIterations,
  requirementUnits,
  updateIterations,
  paintIterations,
  exportIterationMarkdown,
} from "../designs/prd-review-v1/iterations.mjs";
import { createReviewServer } from "../designs/prd-review-v1/server.mjs";

describe("设计器 PRD 的迭代归属", () => {
  it("重排、自动编号和表格对齐保留归属，修改旧版不改变版本创建顺序", () => {
    const original =
      "# 示例\n\n1. 原有功能\n\n| 字段 | 规则 |\n| --- | --- |\n| 名称 | 必填 |\n";
    const baseline = updateIterations("", original, "V0.9");
    const updated = updateIterations(
      baseline,
      original + "\n新增设置\n",
      "V1.0",
    );
    const reordered = updateIterations(
      updated,
      original
        .replace("1. 原有", "3. 原有")
        .replace("| 名称 | 必填 |", "|名称   |必填 |") + "\n新增设置\n",
      "V1.0",
    );
    const data = readIterations(reordered);
    expect(Object.values(data.owners).sort()).toEqual(["V0.9", "V0.9", "V1.0"]);
    const edited = readIterations(
      updateIterations(
        reordered,
        data.body.replace("原有功能", "修改原有功能"),
        "V0.9",
      ),
    );
    expect(edited.iterations).toEqual(["V0.9", "V1.0"]);
    expect(Object.values(edited.owners).sort()).toEqual([
      "V0.9",
      "V0.9",
      "V1.0",
    ]);
  });

  it("仅突出需求单位，标题表头保持原样，导出包含全文且隐藏归属元数据", () => {
    const baseline = updateIterations("", "# 示例\n\n旧规则\n", "V0.9");
    const content = updateIterations(
      baseline,
      readIterations(baseline).body +
        "\n**新规则**\n\n| 字段 | 规则 |\n| --- | --- |\n| 亮度 | -100～100 |\n",
      "V1.0",
    );
    const dom = new JSDOM(
      "<article><h1>示例</h1><p>旧规则</p><p><strong>新规则</strong></p><table><thead><tr><th>字段</th><th>规则</th></tr></thead><tbody><tr><td>亮度</td><td>-100～100</td></tr></tbody></table></article>",
    );
    const article = dom.window.document.querySelector("article")!;
    expect(paintIterations(article, content, "V1.0")).toBe(true);
    expect(
      article.querySelector("h1")!.hasAttribute("data-prd-iteration"),
    ).toBe(false);
    expect(
      article.querySelector("thead tr")!.hasAttribute("data-prd-iteration"),
    ).toBe(false);
    expect(
      article.querySelectorAll('[data-prd-iteration="selected"]'),
    ).toHaveLength(2);
    expect(article.querySelector("p")!.getAttribute("data-prd-iteration")).toBe(
      "other",
    );
    const output = exportIterationMarkdown(content, "V0.9");
    expect(output).toContain("**旧规则**");
    expect(output).toContain("新规则");
    expect(output).not.toContain("**新规则**");
    expect(output).not.toContain("page-prd-iterations");
    dom.window.close();
  });

  it("五个来源章节均为 V0.9，2D 新增设置独立为 V1.0，没有遗留或失效归属", async () => {
    const cloud = readIterations(
      await readFile(
        "designs/prd-review-v1/documents/project-point-cloud-workbench.md",
        "utf8",
      ),
    );
    const image = readIterations(
      await readFile(
        "designs/prd-review-v1/documents/project-image-workbench.md",
        "utf8",
      ),
    );
    expect(cloud.iterations).toEqual(["V0.9"]);
    expect(image.iterations).toEqual(["V0.9", "V1.0"]);
    expect(cloud.body.match(/^## /gm)).toHaveLength(4);
    expect(image.body.match(/^## /gm)).toHaveLength(1);
    expect(cloud.body.match(/!\[/g)).toHaveLength(10);
    expect(image.body.match(/!\[/g)).toHaveLength(2);
    for (const data of [cloud, image]) {
      const units = requirementUnits(data.body);
      expect(Object.keys(data.owners).sort()).toEqual(
        units.map((unit) => unit.key).sort(),
      );
      expect(data.body).not.toMatch(
        /迭代归属|【v|当前使用设计样本|暂存于当前浏览器|50%～300%/,
      );
    }
    for (const unit of requirementUnits(cloud.body))
      expect(cloud.owners[unit.key]).toBe("V0.9");
    const split = image.body.indexOf("#### 6. 图像与标注结果设置");
    const end = image.body.indexOf("### 规则与限制");
    for (const unit of requirementUnits(image.body)) {
      if (
        unit.text.includes("图像平滑") ||
        unit.text.includes("显示属性名") ||
        unit.text.includes("按标注对象列表顺序")
      )
        expect(image.owners[unit.key]).toBe("V1.0");
      if (
        image.body.indexOf(unit.text) < split ||
        (image.body.indexOf(unit.text) > end &&
          (unit.text.startsWith("1.") ||
            unit.text.startsWith("2.") ||
            unit.text.startsWith("![")))
      )
        expect(image.owners[unit.key]).toBe("V0.9");
    }
  });

  it("保存合并会话修订，删除摘要保留，恢复初始正文撤回空修订并还原归属", async () => {
    const directory = await mkdtemp(join(tmpdir(), "prd-iteration-"));
    const original = updateIterations("", "# 原正文\n\n来源规则\n", "V0.9");
    const initial = updateIterations(
      original,
      readIterations(original).body + "\n新增配置\n",
      "V1.0",
    );
    const manifestPath = join(directory, "manifest.json");
    await writeFile(join(directory, "designer.md"), initial);
    await writeFile(join(directory, "legacy.md"), "# 原页面\n\n既有正文\n");
    await writeFile(
      manifestPath,
      JSON.stringify({
        pages: [
          { id: "designer", module: "设计器" },
          { id: "legacy", module: "原页面" },
        ],
        revisions: { 设计器: [{ date: "2026-11-06", content: "历史记录" }] },
      }),
    );
    const server = createReviewServer(
      directory,
      ["designer", "legacy"],
      undefined,
      { manifestPath },
    );
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("测试服务未就绪");
    const base = `http://127.0.0.1:${address.port}`;
    let version = (await (await fetch(base + "/documents/designer")).json())
      .version;
    // 只向临时目录写入；按原有同源白名单及文件哈希协议调用实际处理器。
    const save = async (
      content: string,
      iteration = "V0.9",
      session = "edit-one",
    ) => {
      const response = await fetch(base + "/documents/designer", {
        method: "PUT",
        headers: {
          Origin: "http://127.0.0.1:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content,
          version,
          iteration,
          editSession: session,
        }),
      });
      const result = await response.json();
      if (response.ok) version = result.version;
      return { response, result };
    };
    try {
      expect(
        (await save(readIterations(initial).body, "V9.9")).response.status,
      ).toBe(400);
      const first = await save("# 原正文\n\n修改来源规则\n\n新增配置\n");
      expect(first.response.status).toBe(200);
      expect(first.result.revisions).toHaveLength(2);
      expect(first.result.revisions[1].content).toContain("删除：来源规则");
      expect(
        (await save("# 原正文\n\n再次修改来源规则\n\n新增配置\n")).result
          .revisions,
      ).toHaveLength(2);
      const reverted = await save(readIterations(initial).body);
      expect(reverted.result.revisions).toEqual([
        { date: "2026-11-06", content: "历史记录" },
      ]);
      expect(readIterations(reverted.result.content).owners).toEqual(
        readIterations(initial).owners,
      );
      // 未迁移页面仍按原请求保存，无须猜测迭代版本。
      const legacy = await (await fetch(base + "/documents/legacy")).json();
      const response = await fetch(base + "/documents/legacy", {
        method: "PUT",
        headers: {
          Origin: "http://127.0.0.1:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          version: legacy.version,
          content: "# 原页面\n\n编辑正文\n",
        }),
      });
      expect(response.status).toBe(200);
      expect(
        await readFile(join(directory, "legacy.md"), "utf8"),
      ).not.toContain("page-prd-iterations");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await rm(directory, { recursive: true, force: true });
    }
  });
});
