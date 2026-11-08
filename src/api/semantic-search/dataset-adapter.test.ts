import { afterEach, describe, expect, it, vi } from "vitest";
import { getSearchDesignSamples } from "./dataset-adapter";
import { initialSearchState } from "./seed";
import type { SearchDataset, SearchImage } from "./types";
import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";

useMockFileStorage();
afterEach(() => vi.unstubAllEnvs());

// 文件名、存储路径和渲染 URL 故意不同，防止展示元数据混用。
const image: SearchImage & {
  objectKey?: string | null;
  ingestedAt?: string | null;
} = {
  id: "shared-image",
  hash: "000000000084abcdef",
  name: "夜间道路.png",
  url: "https://images.example.test/render/shared-image",
  width: 1920,
  height: 1080,
  keywords: [],
  nearGroup: "road",
  objectKey: "uploads/roads/original.png",
  ingestedAt: "2026-11-05T09:12:34.000Z",
};

/** 构造完整数据集，状态与成员可分别配置以验证单图向量状态。 */
function createDataset(patch: Partial<SearchDataset> = {}): SearchDataset {
  return {
    id: 910101,
    name: "道路数据集",
    description: "",
    sceneIds: [1],
    autoVector: false,
    sampleIds: [image.id],
    vectorIds: [],
    vectorState: "none",
    source: "browser",
    createdAt: "2026-11-01T00:00:00.000Z",
    imported: 1,
    failed: 0,
    inherited: {},
    ...patch,
  };
}

/** 写入真实状态读取边界；unknown 允许覆盖服务器缺失可选元数据的情形。 */
async function saveState(
  datasets: SearchDataset[],
  images: unknown[] = [image],
): Promise<void> {
  await writeTestMockRecord("semantic-search-design-v1", {
    ...initialSearchState,
    datasets,
    images,
  });
}

describe("dataset sample metadata adapter", () => {
  it("preserves filename, object key, dimensions and image ingestion time", async () => {
    await saveState([createDataset({ vectorIds: [image.id] })]);

    await expect(getSearchDesignSamples(910101, 1, 10)).resolves.toEqual({
      list: [
        {
          id: 132,
          name: "夜间道路.png",
          imagePath: "https://images.example.test/render/shared-image",
          filePath: "uploads/roads/original.png",
          width: 1920,
          height: 1080,
          ingestedAt: "2026-11-05T09:12:34.000Z",
          vectorState: "ready",
        },
      ],
      total: 1,
      page: 1,
      pageSize: 10,
    });
  });

  it.each([undefined, null])(
    "keeps unknown metadata null for %s without using URL or dataset creation time",
    async (missing) => {
      await saveState(
        [createDataset()],
        [
          {
            ...image,
            objectKey: missing,
            width: missing,
            height: missing,
            ingestedAt: missing,
          },
        ],
      );

      const result = await getSearchDesignSamples(910101, 1, 10);
      expect(result?.list[0]).toMatchObject({
        name: "夜间道路.png",
        imagePath: "https://images.example.test/render/shared-image",
        filePath: null,
        width: null,
        height: null,
        ingestedAt: null,
        vectorState: "none",
      });
    },
  );

  it.each<{ patch: Partial<SearchDataset>; expected: string }>([
    // 已有向量优先于历史错误和仍在运行的批任务。
    {
      patch: {
        vectorIds: [image.id],
        vectorState: "running",
        errors: [{ sampleId: image.id, reason: "旧任务失败" }],
      },
      expected: "ready",
    },
    {
      patch: {
        vectorState: "running",
        errors: [{ sampleId: image.id, reason: "向量失败" }],
      },
      expected: "failed",
    },
    { patch: { vectorState: "running" }, expected: "running" },
    // 其他图片及只有文件名的错误不能归到当前样本。
    {
      patch: {
        vectorState: "running",
        errors: [
          { sampleId: "other-image", reason: "其他图片失败" },
          { name: image.name, reason: "无法定位样本的错误" },
        ],
      },
      expected: "running",
    },
    { patch: { vectorState: "ready" }, expected: "none" },
    { patch: { vectorState: "partial" }, expected: "none" },
    { patch: { vectorState: "none" }, expected: "none" },
  ])(
    "maps sample vector state to $expected for $patch",
    async ({ patch, expected }) => {
      await saveState([createDataset(patch)]);

      const result = await getSearchDesignSamples(910101, 1, 10);
      expect(result?.list[0]).toHaveProperty("vectorState", expected);
    },
  );

  it("uses the requested dataset for a shared image and reloads status on each query", async () => {
    const ready = createDataset({ vectorIds: [image.id] });
    const failed = createDataset({
      id: 910102,
      errors: [{ sampleId: image.id, reason: "该数据集向量失败" }],
    });
    await saveState([ready, failed]);

    const first = await getSearchDesignSamples(910101, 1, 10);
    const second = await getSearchDesignSamples(910102, 1, 10);
    expect(first?.list[0]).toHaveProperty("vectorState", "ready");
    expect(second?.list[0]).toHaveProperty("vectorState", "failed");

    await saveState([ready, { ...failed, errors: [], vectorState: "running" }]);
    const refreshed = await getSearchDesignSamples(910102, 1, 10);
    expect(refreshed?.list[0]).toHaveProperty("vectorState", "running");
  });

  it("keeps pagination and missing image handling without fabricating samples", async () => {
    await saveState([
      createDataset({ sampleIds: ["missing-image", image.id] }),
    ]);

    const first = await getSearchDesignSamples(910101, 1, 1);
    expect(first).toEqual({ list: [], total: 2, page: 1, pageSize: 1 });
    const second = await getSearchDesignSamples(910101, 2, 1);
    expect(second).toMatchObject({
      list: [{ name: "夜间道路.png", filePath: "uploads/roads/original.png" }],
      total: 2,
      page: 2,
      pageSize: 1,
    });
  });

  it.each([101, 919999])(
    "leaves unregistered dataset %s to the production API",
    async (id) => {
      await saveState([createDataset()]);

      await expect(getSearchDesignSamples(id, 1, 10)).resolves.toBeNull();
    },
  );
});
