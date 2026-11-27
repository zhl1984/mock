import { expect, it } from "vitest";
import { getDatasetStorageFolders } from "./dataset-storage";
/** 目录选择保留分页和输入约束，不依赖对象存储接口。 */
it("本地目录覆盖第二页且拒绝越界游标及商户路径", async () => {
  const first = await getDatasetStorageFolders("1");
  expect(first.folders).toHaveLength(20);
  expect(first.cursor).toBe("20");
  const second = await getDatasetStorageFolders("1", first.cursor!);
  expect(second.folders.length).toBeGreaterThan(0);
  expect(second.cursor).toBeNull();
  await expect(getDatasetStorageFolders("../1")).rejects.toThrow();
  await expect(getDatasetStorageFolders("1", "arbitrary")).rejects.toThrow();
});
