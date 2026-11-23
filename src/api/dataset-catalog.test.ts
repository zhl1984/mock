import {
  useMockFileStorage,
  writeTestMockRecord,
  readTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Dataset } from "./dataset";
const mocks = vi.hoisted(() => ({ samples: vi.fn() }));
vi.mock("./dataset", () => ({ getDatasetSamplesApi: mocks.samples }));
import {
  applyDatasetCatalog,
  createDatasetIdentity,
  copyDatasetReference,
  getDatasetCatalog,
  saveDatasetIdentity,
  updateLlmDemoScenes,
  updateReferenceSettings,
} from "./dataset-catalog";
const source: Dataset = {
  id: 101,
  name: "道路",
  dataType: "IMAGE",
  status: "SUCCESS",
  itemCount: 201,
  projectReferenceCount: 3,
  description: "原说明",
  isDeleted: false,
  createdAt: null,
  updatedAt: null,
};
const clicked = new Date(2026, 10, 6, 12, 34, 56);
beforeEach(async () => {
  mocks.samples.mockReset();
  await writeTestMockRecord("dataset-catalog-v1", {
    schema: 1,
    identities: {},
    copies: [],
  });
});
describe("数据集身份及URL引用复制", () => {
  it("重新读取目录后保留内置样例的关联场景，清空后不恢复默认值", async () => {
    const demo = { ...source, id: 920011, sceneIds: [11] };
    const datasets = [demo, source];
    expect(applyDatasetCatalog(datasets, await getDatasetCatalog())).toEqual(
      datasets,
    );

    await updateLlmDemoScenes([11, 1]);
    expect(applyDatasetCatalog(datasets, await getDatasetCatalog())).toEqual([
      { ...demo, sceneIds: [11, 1] },
      source,
    ]);

    await updateLlmDemoScenes([]);
    expect(applyDatasetCatalog(datasets, await getDatasetCatalog())).toEqual([
      { ...demo, sceneIds: [] },
      source,
    ]);
  });
  it("确认时间生成14位ID且保留操作人和精确时间", async () => {
    const identity = createDatasetIdentity("张三", clicked);
    expect(identity).toEqual({
      datasetCode: "20261106123456",
      createdBy: "张三",
      createdAt: clicked.toISOString(),
    });
    await saveDatasetIdentity(101, identity);
    expect((await getDatasetCatalog()).identities[101]).toEqual(identity);
  });
  it("读取全部页并仅冻结原样本URL，副本按点击时间创建", async () => {
    const samples = Array.from({ length: 201 }, (_, id) => ({
      id,
      name: `${id}.jpg`,
      imagePath: `https://images.test/${id}?token=original`,
    }));
    mocks.samples.mockImplementation(async ({ page, pageSize }) => ({
      list: samples.slice((page - 1) * pageSize, page * pageSize),
      total: 201,
      page,
      pageSize,
    }));
    const identity = createDatasetIdentity("李四", clicked);
    const result = await copyDatasetReference(source, identity);
    expect(result).toMatchObject({
      id: 20261106123456,
      datasetCode: "20261106123456",
      name: "道路-副本",
      createdBy: "李四",
      createdAt: clicked.toISOString(),
      itemCount: 201,
      projectReferenceCount: 0,
      sourceDatasetId: 101,
    });
    expect(mocks.samples).toHaveBeenCalledTimes(2);
    const state = await getDatasetCatalog();
    expect(state.copies[0]!.samples).toEqual(samples);
    expect(await readTestMockRecord("dataset-catalog-v1")).toEqual(state);
    expect(source.name).toBe("道路");
    await expect(copyDatasetReference(source, identity)).rejects.toThrow(
      "同一秒",
    );
    expect((await getDatasetCatalog()).copies).toHaveLength(1);
  });
  it.each([null, "FAILED"] as const)(
    "状态%s不得复制或读取样本",
    async (status) => {
      await expect(
        copyDatasetReference(
          { ...source, status },
          createDatasetIdentity("操作人", clicked),
        ),
      ).rejects.toThrow("已就绪");
      expect(mocks.samples).not.toHaveBeenCalled();
    },
  );
  it("分页失败和保存失败都不留下半成品", async () => {
    mocks.samples.mockRejectedValueOnce(new Error("读取失败"));
    const identity = createDatasetIdentity("操作人", clicked);
    await expect(copyDatasetReference(source, identity)).rejects.toThrow(
      "读取失败",
    );
    expect((await getDatasetCatalog()).copies).toEqual([]);
    mocks.samples.mockResolvedValue({
      list: [],
      total: 0,
      page: 1,
      pageSize: 200,
    });
    failMockFileWrites();
    await expect(
      copyDatasetReference({ ...source, itemCount: 0 }, identity),
    ).rejects.toThrow();
    expect((await getDatasetCatalog()).copies).toEqual([]);
  });
  it("关联场景和已有向量独立保存，二次复制沿用副本快照", async () => {
    const search = {
      id: 101,
      name: "道路",
      description: "",
      sceneIds: [11, 22],
      autoVector: false,
      sampleIds: ["s1", "s2"],
      vectorIds: ["s1"],
      vectorState: "partial" as const,
      source: "browser" as const,
      createdAt: "2026-11-01T00:00:00Z",
      imported: 2,
      failed: 0,
      inherited: {},
    };
    mocks.samples.mockResolvedValue({
      list: [
        {
          id: 1,
          name: "1.jpg",
          imagePath: "https://images.test/1",
          vectorState: "ready",
        },
        {
          id: 2,
          name: "2.jpg",
          imagePath: "https://images.test/2",
          vectorState: "none",
        },
      ],
      total: 2,
      page: 1,
      pageSize: 200,
    });
    const copy = await copyDatasetReference(
      { ...source, itemCount: 2 },
      createDatasetIdentity("操作人", clicked),
      { search },
    );
    search.sceneIds.splice(0);
    search.vectorIds.push("s2");
    const saved = (await getDatasetCatalog()).copies[0]!;
    expect(saved.search).toMatchObject({
      id: copy.id,
      name: "道路-副本",
      sceneIds: [11, 22],
      vectorIds: ["s1"],
      vectorState: "partial",
    });
    await updateReferenceSettings(copy.id, { sceneIds: [33] });
    expect((await getDatasetCatalog()).copies[0]!.search?.sceneIds).toEqual([
      33,
    ]);
    expect(search.sceneIds).toEqual([]);
    const second = await copyDatasetReference(
      copy,
      createDatasetIdentity("操作人", new Date(clicked.getTime() + 1000)),
    );
    expect((await getDatasetCatalog()).copies[1]!.search).toMatchObject({
      id: second.id,
      sceneIds: [33],
      vectorIds: ["s1"],
    });
  });
});
