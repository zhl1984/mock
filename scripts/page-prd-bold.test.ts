// @vitest-environment node
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  readIterations,
  requirementUnits,
  updateIterations,
  assignIteration,
} from "../designs/prd-review-v1/iterations.mjs";
import { createReviewServer } from "../designs/prd-review-v1/server.mjs";

/** 通过真实需求单位查询归属，不依赖指纹实现或单位的排列位置。 */
function owner(content: string, text: string): string | undefined {
  const data = readIterations(content);
  const unit = requirementUnits(data.body).find((item) =>
    item.text.includes(text),
  );
  return unit && data.owners[unit.key];
}

describe("主动加粗归入当前迭代", () => {
  it("明确选文可迁移已有粗体和多个单位，拒绝不存在的目标", () => {
    const initial = updateIterations(
      "",
      "# 示例\n\n**原有规则**\n\n另一个规则\n",
      "V0.9",
    );
    const content = updateIterations(
      initial,
      readIterations(initial).body + "\n当前规则\n",
      "V1.0",
    );
    const keys = requirementUnits(readIterations(initial).body).map(
      (unit) => unit.key,
    );
    const result = assignIteration(content, keys, "V1.0");
    expect(owner(result, "原有规则")).toBe("V1.0");
    expect(owner(result, "另一个规则")).toBe("V1.0");
    expect(readIterations(result).body).toBe(readIterations(content).body);
    expect(() => assignIteration(content, ["invalid"], "V1.0")).toThrow();
  });
  it.each([
    ["原有规则", "**原有规则**"],
    ["1. 原有规则", "1. **原有规则**"],
    [
      "| 字段 | 规则 |\n| --- | --- |\n| 名称 | 原有规则 |",
      "| 字段 | 规则 |\n| --- | --- |\n| 名称 | **原有规则** |",
    ],
  ])("只迁移新增加粗的独立需求单位：%s", (before, after) => {
    const initial = updateIterations(
      "",
      "# 示例\n\n" + before + "\n\n未改规则\n",
      "V0.9",
    );
    const updated = updateIterations(
      initial,
      "# 示例\n\n" + after + "\n\n未改规则\n",
      "V1.0",
    );
    expect(owner(updated, "原有规则")).toBe("V1.0");
    expect(owner(updated, "未改规则")).toBe("V0.9");
    expect(readIterations(updated).iterations).toEqual(["V0.9", "V1.0"]);
  });

  it("已有粗体和普通保存不迁移，去掉新加粗仍保留已指定归属", () => {
    const initial = updateIterations(
      "",
      "# 示例\n\n**既有粗体**\n\n原有规则\n",
      "V0.9",
    );
    const unchanged = updateIterations(
      initial,
      readIterations(initial).body,
      "V1.0",
    );
    expect(owner(unchanged, "既有粗体")).toBe("V0.9");
    const bold = updateIterations(
      unchanged,
      readIterations(unchanged).body.replace("原有规则", "**原有规则**"),
      "V1.0",
    );
    const removed = updateIterations(
      bold,
      readIterations(initial).body,
      "V0.9",
    );
    expect(owner(removed, "原有规则")).toBe("V1.0");
    expect(owner(removed, "既有粗体")).toBe("V0.9");
  });

  it("真实自动保存及同轮去掉粗体保留归属，删除恢复仍还原原需求版本", async () => {
    const directory = await mkdtemp(join(tmpdir(), "prd-bold-save-"));
    const baseline = updateIterations(
      "",
      "# 示例\n\n原有规则\n\n恢复规则\n\n**既有粗体**\n",
      "V0.9",
    );
    const initial = updateIterations(
      baseline,
      readIterations(baseline).body + "\n当前版本规则\n",
      "V1.0",
    );
    await writeFile(join(directory, "example.md"), initial);
    const manifestPath = join(directory, "manifest.json");
    await writeFile(
      manifestPath,
      JSON.stringify({
        pages: [{ id: "example", module: "示例" }],
        revisions: {},
      }),
    );
    const server = createReviewServer(directory, ["example"], undefined, {
      manifestPath,
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("测试服务未就绪");
    const url = `http://127.0.0.1:${address.port}/documents/example`;
    let version = (await (await fetch(url)).json()).version;
    /** 沿用来源白名单和磁盘哈希，每次提交仅以服务端成功结果更新版本。 */
    const save = async (content: string, assignUnits?: string[]) => {
      const response = await fetch(url, {
        method: "PUT",
        headers: {
          Origin: "http://127.0.0.1:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content,
          version,
          iteration: "V1.0",
          editSession: "bold-session",
          assignUnits,
        }),
      });
      expect(response.status).toBe(200);
      const result = await response.json();
      version = result.version;
      return result.content as string;
    };
    try {
      const body = readIterations(initial).body;
      const invalid = await fetch(url, {
        method: "PUT",
        headers: {
          Origin: "http://127.0.0.1:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: body,
          version,
          iteration: "V1.0",
          editSession: "invalid-target",
          assignUnits: ["missing-unit"],
        }),
      });
      expect(invalid.status).toBe(400);
      expect(await readFile(join(directory, "example.md"), "utf8")).toBe(
        initial,
      );
      const boldBody = body.replace("原有规则", "**原有规则**");
      expect(owner(await save(boldBody), "原有规则")).toBe("V1.0");
      expect(owner(await save(boldBody), "原有规则")).toBe("V1.0");
      expect(owner(await save(body), "原有规则")).toBe("V1.0");
      await save(body.replace("恢复规则\n\n", ""));
      const restored = await save(body);
      expect(owner(restored, "恢复规则")).toBe("V0.9");
      expect(owner(restored, "原有规则")).toBe("V1.0");
      expect(owner(restored, "既有粗体")).toBe("V0.9");
      const alreadyBold = requirementUnits(body).find((unit) =>
        unit.text.includes("既有粗体"),
      )!;
      const explicit = await save(body, [alreadyBold.key]);
      expect(owner(explicit, "既有粗体")).toBe("V1.0");
      expect(owner(await save(body), "既有粗体")).toBe("V1.0");
      expect(await readFile(join(directory, "example.md"), "utf8")).toBe(
        explicit,
      );
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      // 仅清理本测试创建的系统临时目录。
      await rm(directory, { recursive: true, force: true });
    }
  });
});
