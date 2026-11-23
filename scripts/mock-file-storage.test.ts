// @vitest-environment node
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMockFileApi } from "./mock-file-storage";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "mock-files-"));
});
afterEach(async () => rm(root, { recursive: true, force: true }));

describe("项目 mock 文件接口", () => {
  it("真实文件保存空集合，重建服务后仍能读取", async () => {
    const api = createMockFileApi(root);
    const key = "project-design-v1";
    expect((await api({ method: "GET", key })).status).toBe(404);
    expect((await api({ method: "PUT", key, data: [] })).status).toBe(200);
    expect(
      JSON.parse(await readFile(join(root, "data", `${key}.json`), "utf8")),
    ).toEqual([]);
    expect(
      (await createMockFileApi(root)({ method: "GET", key })).body.data,
    ).toEqual([]);
  });

  it("原子保存不存在的运维目录，拒绝重复初始化", async () => {
    const api = createMockFileApi(root);
    const key = "platform-dataset-catalog-v1";
    expect(
      (
        await api({
          method: "PUT",
          key,
          expectedData: null,
          data: { datasets: [], assets: {} },
        })
      ).body.data,
    ).toBe(true);
    expect(
      (
        await api({
          method: "PUT",
          key,
          expectedData: null,
          data: { datasets: ["stale"], assets: {} },
        })
      ).body.data,
    ).toBe(false);
  });

  it("同键写入后总是完整 JSON，损坏记录失败且保留原值", async () => {
    const api = createMockFileApi(root);
    await Promise.all([
      api({ method: "PUT", key: "project-design-v1", data: { value: 1 } }),
      api({ method: "PUT", key: "project-design-v1", data: { value: 2 } }),
    ]);
    expect(
      (await api({ method: "GET", key: "project-design-v1" })).body.data,
    ).toEqual({ value: 2 });
    await writeFile(join(root, "data", "project-design-v1.json"), "{");
    expect(
      (await api({ method: "GET", key: "project-design-v1" })).status,
    ).toBe(500);
    expect(
      await readFile(join(root, "data", "project-design-v1.json"), "utf8"),
    ).toBe("{");
  });

  it("迁移冲突只备份旧值，不覆盖文件，重试不重复备份", async () => {
    const api = createMockFileApi(root);
    await api({
      method: "PUT",
      key: "project-design-v1",
      data: { name: "文件" },
    });
    const records = [
      {
        key: "project-design-v1",
        value: { name: "浏览器" },
        source: "localStorage",
      },
    ];
    expect((await api({ method: "POST", records })).status).toBe(200);
    await api({ method: "POST", records });
    expect(
      (await api({ method: "GET", key: "project-design-v1" })).body.data,
    ).toEqual({ name: "文件" });
    const backups = await readdir(join(root, "migrations"));
    expect(backups).toHaveLength(1);
    expect(
      JSON.parse(await readFile(join(root, "migrations", backups[0]), "utf8"))
        .value,
    ).toEqual({ name: "浏览器" });
  });

  it("未知键、路径穿越与跨源请求不产生文件", async () => {
    const api = createMockFileApi(root);
    expect(
      (await api({ method: "PUT", key: "../../secret", data: {} })).status,
    ).toBe(400);
    expect(
      (
        await api({
          method: "POST",
          records: [
            { key: "auth-token", value: "token", source: "localStorage" },
          ],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await api({
          method: "PUT",
          key: "project-design-v1",
          data: [],
          origin: "https://evil.example",
          host: "localhost:3000",
        })
      ).status,
    ).toBe(403);
    expect(await readdir(root)).toEqual([]);
  });
});
