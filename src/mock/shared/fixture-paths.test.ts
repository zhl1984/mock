import { readdir, readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

/** 文件名参与 Vite 模块 URL，必须避免百分号编码被开发服务器再次解码。 */
describe("mock fixture module paths", () => {
  it("所有样例文件名都可安全作为开发模块路径", async () => {
    const names = await readdir("src/mock/fixtures");
    expect(
      names.filter((name) => !/^[a-zA-Z0-9._-]+\.json$/.test(name)),
    ).toEqual([]);
  });
  it("显式索引保留医学样本的原业务键", async () => {
    const index = JSON.parse(
      await readFile("src/mock/fixtures/index.json", "utf8"),
    ) as Record<string, string>;
    expect(Object.values(index)).toContain(
      'medical-annotation:["PJ202610210001","medical-task-1","medical-task-1-sample-1"]',
    );
  });
});
