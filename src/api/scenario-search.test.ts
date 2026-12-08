import { afterEach, expect, it, vi } from "vitest";

const requests = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("@/api/http", () => ({
  default: requests,
  getHttpResponseMessage: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.clearAllMocks();
});

// 关闭多模态后仍须回传查询所得 ID 和数字模板 ID。
it("按配置契约查询并保存编辑结果", async () => {
  vi.stubEnv("VITE_SCENE_SEARCH_MOCK", "false");
  const api = await import("./scenario-search");
  const config = {
    historyDays: 30,
    vectorSimilarity: 0.8,
    enableSimilarityDeduplication: 1,
    rearrangeSimilarity: 0.7,
    rearrangeRecallNum: 50,
    enableMultimodal: 1,
    promptTemplateId: 9876,
  };
  requests.get.mockResolvedValue({
    data: { code: "0", data: { id: 4321, config } },
  });
  requests.post.mockResolvedValue({ data: { code: "0", data: null } });
  const result = await api.getSearchConfig();
  expect(requests.get).toHaveBeenCalledWith("/scene-search-configs/get", {
    redirectOnNotFound: false,
  });
  await api.saveSearchConfig(result.id, {
    ...result.config,
    multimodal: false,
  });
  expect(requests.post).toHaveBeenCalledWith(
    "/scene-search-configs/save",
    { id: 4321, config: { ...config, enableMultimodal: 0 } },
    { redirectOnNotFound: false },
  );
});

// 推荐请求应传当前筛选条件，并使用服务端规定的候选状态编码。
it.each([
  ["outside", "not_selected"],
  ["inside", "selected"],
  ["all", "all"],
] as const)("映射候选状态 %s 并传递排除词", async (status, candidateStatus) => {
  vi.stubEnv("VITE_SCENE_SEARCH_MOCK", "false");
  const api = await import("./scenario-search");
  requests.post.mockResolvedValue({
    data: { code: "0", data: { words: ["车辆"] } },
  });
  await expect(
    api.getSceneSuggestions(8, { datasetIds: [101], status }, ["道路"]),
  ).resolves.toEqual(["车辆"]);
  expect(requests.post).toHaveBeenCalledWith(
    "/semantic-search/recommend-words",
    { sceneId: 8, datasetIds: [101], candidateStatus, excludeWords: ["道路"] },
    { redirectOnNotFound: false },
  );
});

// 设计模式应能保存再读取配置，并排除上一批展示的词。
it("Mock 保留编辑结果并支持换批", async () => {
  const api = await import("./scenario-search");
  const { id, config } = await api.getSearchConfig();
  await api.saveSearchConfig(id, {
    ...config,
    prompt: 2002,
    multimodal: false,
  });
  expect((await api.getSearchConfig()).config).toEqual({
    ...config,
    prompt: 2002,
    multimodal: false,
  });
  const query = { datasetIds: [101], status: "all" } as const;
  const args = { datasetIds: [...query.datasetIds], status: query.status };
  const first = await api.getSceneSuggestions(1, args, []);
  const next = await api.getSceneSuggestions(1, args, first);
  expect(first).toHaveLength(3);
  expect(next).toHaveLength(3);
  expect(next.some((word) => first.includes(word))).toBe(false);
  expect(requests.post).not.toHaveBeenCalled();
});

// 同一记录的分页、详情和回放必须使用相同的快照，重新提交才产生新记录。
it("Mock 按记录分页、回放、查详情并删除历史", async () => {
  vi.stubEnv("VITE_SCENE_SEARCH_MOCK", "true");
  const { createSceneSearchApi, getSceneDefaults } = await import(
    "./scenario-search"
  );
  const api = createSceneSearchApi();
  const { query } = await getSceneDefaults();
  const submitted = { ...query, sceneId: 10 };
  const page = { pageNo: 1, pageSize: 1 };
  const first = await api.search(submitted, page);
  const next = await api.search(
    submitted,
    { ...page, pageNo: 2 },
    first.recordId,
  );
  expect(next.recordId).toBe(first.recordId);
  expect(next.items[0].id).not.toBe(first.items[0].id);
  const repeated = await api.search(submitted, page);
  expect(repeated.recordId).not.toBe(first.recordId);
  const history = await api.list();
  expect(history.entries.map((entry) => entry.id)).toEqual([
    repeated.recordId,
    first.recordId,
  ]);
  expect(await api.results(first.recordId, page)).toMatchObject({
    ...first,
    query: submitted,
  });
  expect(await api.detail(first.items[0].id, first.recordId)).toMatchObject({
    itemId: first.items[0].id,
    score: first.items[0].score,
    queryText: query.keyword,
  });
  await api.remove(first.recordId);
  expect((await api.list()).total).toBe(1);
  await expect(api.results(first.recordId, page)).rejects.toThrow();
  await expect(api.detail(first.items[0].id, first.recordId)).rejects.toThrow();
});

// 真实请求必须区分首次提交、翻页和回放，且详情须携带记录 ID。
it("五个请求使用协议指定的路径、请求体和 query 参数", async () => {
  vi.stubEnv("VITE_SCENE_SEARCH_MOCK", "false");
  const { createSceneSearchApi } = await import("./scenario-search");
  const api = createSceneSearchApi();
  const page = { pageNo: 1, pageSize: 10 };
  const item = {
    itemId: 2,
    datasetId: 200,
    itemPath: "image.jpg",
    thumbnailPath: "thumb.jpg",
    score: 0.86,
    itemName: "2.jpg",
  };
  const data = { ...page, total: 1, recordId: 12, list: [item] };
  const query = {
    sceneId: 10,
    datasetIds: [200],
    status: "outside",
    keyword: "道路",
  } as const;
  const submitted = { ...query, datasetIds: [...query.datasetIds] };
  const condition = {
    sceneId: 10,
    datasetIds: [200],
    candidateStatus: "not_selected",
    queryText: "道路",
  };
  const options = { redirectOnNotFound: false };
  requests.post.mockResolvedValue({ data: { code: "0", data } });
  expect((await api.search(submitted, page)).items[0].url).toBe("thumb.jpg");
  expect(requests.post).toHaveBeenLastCalledWith(
    "/semantic-search/search",
    { ...condition, ...page },
    options,
  );
  await api.search(submitted, { ...page, pageNo: 2 }, 12);
  expect(requests.post).toHaveBeenLastCalledWith(
    "/semantic-search/search",
    { ...condition, ...page, pageNo: 2, recordId: 12 },
    options,
  );
  requests.get.mockResolvedValueOnce({
    data: {
      code: "0",
      data: {
        ...item,
        storagePath: "2.jpg",
        resolution: "1 × 1",
        datasetName: "示例",
        queryText: "道路",
        vectorSimilarity: 0.2,
      },
    },
  });
  await api.detail(2, 12);
  expect(requests.get).toHaveBeenLastCalledWith("/semantic-search/items/2", {
    ...options,
    params: { recordId: 12 },
  });
  requests.get.mockResolvedValueOnce({
    data: { code: 0, data: { ...page, total: 0, list: [] } },
  });
  await api.list(page);
  expect(requests.get).toHaveBeenLastCalledWith("/semantic-search/record", {
    ...options,
    params: page,
  });
  const config = {
    historyDays: 30,
    vectorSimilarity: 0.2,
    enableSimilarityDeduplication: 0,
    rearrangeSimilarity: 0.5,
    rearrangeRecallNum: 50,
    enableMultimodal: 0,
    promptTemplateId: null,
  };
  requests.get.mockResolvedValueOnce({
    data: { code: "0", data: { ...data, condition, config } },
  });
  expect((await api.results(12, page)).query).toEqual(submitted);
  expect(requests.get).toHaveBeenLastCalledWith(
    "/semantic-search/record/12/results",
    { ...options, params: page },
  );
  requests.delete.mockResolvedValueOnce({ data: { code: "0", data: null } });
  await api.remove(12);
  expect(requests.delete).toHaveBeenLastCalledWith(
    "/semantic-search/record/12",
    options,
  );
});

// 候选库 Mock 应支持搜索、分页、详情查询、标记已生成、单条删除与清空。
it("候选库 Mock 支持检索过滤、详情查询、生成状态更新及删除清空", async () => {
  const { createCandidateLibraryApi } = await import("./scenario-search");
  const api = createCandidateLibraryApi();

  const firstPage = await api.list("", { pageNo: 1, pageSize: 20 });
  expect(firstPage.total).toBe(95);
  expect(firstPage.items).toHaveLength(20);
  expect(firstPage.allIds).toHaveLength(95);

  const firstItem = firstPage.items[0];
  const detail = await api.detail(firstItem.id);
  expect(detail).toMatchObject({
    itemId: firstItem.id,
    itemName: firstItem.name,
    datasetName: firstItem.datasetName,
  });

  const filtered = await api.list(firstItem.name.slice(0, 8), {
    pageNo: 1,
    pageSize: 20,
  });
  expect(filtered.items.some((item) => item.id === firstItem.id)).toBe(true);

  await expect(api.exportItems()).resolves.toHaveLength(95);
  await expect(api.exportItems([firstItem.id])).resolves.toHaveLength(1);

  await expect(api.generateDataset([firstItem.id])).resolves.toBe(1);
  const updated = await api.list("", { pageNo: 1, pageSize: 20 });
  expect(updated.items[0].generated).toBe(true);

  await api.remove(firstItem.id);
  const afterRemove = await api.list("", { pageNo: 1, pageSize: 20 });
  expect(afterRemove.total).toBe(94);
  await expect(api.detail(firstItem.id)).rejects.toThrow();

  await api.clear();
  const afterClear = await api.list("", { pageNo: 1, pageSize: 20 });
  expect(afterClear.total).toBe(0);
  expect(afterClear.items).toEqual([]);
});
