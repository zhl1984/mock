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

// 即使处于默认 Mock 模式，/semantic-search/search 与 /semantic-search/frames/{frameId} 也必须直接发起真实请求。
it("默认模式下 /semantic-search/search 与帧详情直接调用真实接口", async () => {
  vi.stubEnv("VITE_SCENE_SEARCH_MOCK", "true");
  const { createSceneSearchApi } = await import("./scenario-search");
  const api = createSceneSearchApi();
  const page = { pageNo: 1, pageSize: 10 };
  requests.post.mockResolvedValueOnce({
    data: {
      code: "0",
      data: {
        ...page,
        total: 1,
        recordId: 88,
        list: [
          {
            frameId: 101,
            datasetId: 200,
            framePath: "frame.jpg",
            thumbnailPath: null,
            score: 0.91,
            frameName: "101.jpg",
            inCandidate: true,
          },
        ],
      },
    },
  });
  const result = await api.search(
    {
      sceneId: 10,
      datasetIds: [200],
      status: "all",
      keyword: "道路",
    },
    page,
  );
  expect(requests.post).toHaveBeenCalledWith(
    "/semantic-search/search",
    {
      sceneId: 10,
      datasetIds: [200],
      candidateStatus: "all",
      queryText: "道路",
      ...page,
    },
    { redirectOnNotFound: false },
  );
  expect(result.recordId).toBe(88);
  expect(result.items[0]).toMatchObject({
    id: 101,
    name: "101.jpg",
    url: "frame.jpg",
    inCandidate: true,
    similarity: 91,
  });

  requests.get.mockResolvedValueOnce({
    data: {
      code: "0",
      data: {
        frameId: 101,
        datasetId: 200,
        framePath: "frame.jpg",
        thumbnailPath: null,
        score: 0.91,
        frameName: "101.jpg",
        inCandidate: false,
        resolution: "500x375",
        datasetName: "文搜图测试数据集",
        queryText: "道路上的汽车",
        vectorSimilarity: 0.55,
      },
    },
  });
  const detail = await api.detail(101, 88);
  expect(requests.get).toHaveBeenCalledWith("/semantic-search/frames/101", {
    redirectOnNotFound: false,
    params: { recordId: 88 },
  });
  expect(detail).toMatchObject({
    frameName: "101.jpg",
    resolution: "500x375",
    datasetName: "文搜图测试数据集",
    queryText: "道路上的汽车",
    vectorSimilarity: 0.55,
  });

  requests.get.mockResolvedValueOnce({
    data: {
      code: "0",
      data: {
        ...page,
        total: 2,
        list: [
          {
            recordId: 35,
            operationType: "VECTOR_SEARCH",
            queryText: "白天的高速公路行车",
            sceneId: 277,
            candidateStatus: "all",
            datasets: [{ datasetId: 368, datasetName: "文搜图测试数据集" }],
            selectedCount: 10,
            searchCount: 8,
            createdAt: "2026-12-08T18:14:08.884+08:00",
            config: {
              historyDays: 30,
              vectorSimilarity: 0.55,
              enableSimilarityDeduplication: 0,
              rearrangeSimilarity: 0.6,
              rearrangeRecallNum: 20,
              enableMultimodal: 0,
              promptTemplateId: null,
            },
          },
          {
            recordId: 12,
            operationType: "VECTOR_SEARCH",
            queryText: null,
            sceneId: null,
            candidateStatus: null,
            datasets: [{ datasetId: 368, datasetName: null }],
            selectedCount: null,
            searchCount: null,
            createdAt: null,
            config: null,
          },
        ],
      },
    },
  });
  const history = await api.list(page);
  expect(requests.get).toHaveBeenLastCalledWith("/semantic-search/record", {
    redirectOnNotFound: false,
    params: page,
  });
  expect(history.entries).toHaveLength(2);
  expect(history.entries[0]).toMatchObject({
    id: 35,
    recallCount: 8,
    sampleCount: 10,
    datasetNames: ["文搜图测试数据集"],
  });
  expect(history.entries[1]).toMatchObject({
    id: 12,
    recallCount: 0,
    sampleCount: 0,
    datasetNames: [],
    config: null,
  });

  requests.get.mockResolvedValueOnce({
    data: {
      code: "0",
      data: {
        ...page,
        total: 0,
        recordId: 88,
        list: [],
        condition: {
          sceneId: 10,
          datasetIds: [200],
          candidateStatus: "all",
          queryText: "道路",
        },
        config: {
          historyDays: 7,
          vectorSimilarity: 0.55,
          enableSimilarityDeduplication: 0,
          rearrangeSimilarity: 0.5,
          rearrangeRecallNum: 20,
          enableMultimodal: 0,
          promptTemplateId: null,
        },
      },
    },
  });
  await api.results(88, page);
  expect(requests.get).toHaveBeenLastCalledWith(
    "/semantic-search/record/88/results",
    {
      redirectOnNotFound: false,
      params: page,
    },
  );

  requests.delete.mockResolvedValueOnce({ data: { code: "0", data: null } });
  await api.remove(88);
  expect(requests.delete).toHaveBeenLastCalledWith(
    "/semantic-search/record/88",
    { redirectOnNotFound: false },
  );
});

// 真实请求必须区分首次提交、翻页和回放，且详情须携带记录 ID。
it("五个请求使用协议指定的路径、请求体和 query 参数", async () => {
  vi.stubEnv("VITE_SCENE_SEARCH_MOCK", "false");
  const { createSceneSearchApi } = await import("./scenario-search");
  const api = createSceneSearchApi();
  const page = { pageNo: 1, pageSize: 10 };
  const frame = {
    frameId: 2,
    datasetId: 200,
    framePath: "image.jpg",
    thumbnailPath: "thumb.jpg",
    score: 0.86,
    frameName: "2.jpg",
  };
  const item = {
    ...frame,
    inCandidate: false,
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
  const searchResult = await api.search(submitted, page);
  expect(searchResult.items[0]).toMatchObject({
    id: 2,
    name: "2.jpg",
    url: "thumb.jpg",
    frameId: 2,
    frameName: "2.jpg",
    framePath: "image.jpg",
    inCandidate: false,
  });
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
        ...frame,
        resolution: "1 × 1",
        datasetName: "示例",
        queryText: "道路",
        vectorSimilarity: 0.2,
      },
    },
  });
  await api.detail(2, 12);
  expect(requests.get).toHaveBeenLastCalledWith("/semantic-search/frames/2", {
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
  expect(firstItem.inCandidate).toBe(true);
  const detail = await api.detail(firstItem.id);
  expect(detail).toMatchObject({
    frameId: firstItem.id,
    frameName: firstItem.name,
    framePath: firstItem.framePath,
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

// 场景数据集选项始终请求真实接口，默认以 pageSize 100 一次查询，并仅允许 SUCCESS 状态可选。
it("按场景查询数据集选项并映射展示文案与禁用状态", async () => {
  const { getSceneDatasetOptions } = await import("./scenario-search");
  requests.get.mockResolvedValueOnce({
    data: {
      code: "0",
      message: "success",
      data: {
        pageNo: 1,
        pageSize: 100,
        total: 3,
        list: [
          {
            id: 297,
            name: "安防监控",
            vectorGeneration: {
              jobId: 7301,
              status: "SUCCESS",
              finished: true,
              generatedCount: 20,
              failedCount: 0,
              totalCount: 20,
            },
          },
          {
            id: 298,
            name: "道路采集",
            vectorGeneration: {
              jobId: 7302,
              status: "PARTIAL_FAILED",
              finished: true,
              generatedCount: 15,
              failedCount: 5,
              totalCount: 20,
            },
          },
          {
            id: 299,
            name: "待初始化",
            vectorGeneration: null,
          },
        ],
      },
    },
  });

  const options = await getSceneDatasetOptions({ sceneId: 10, keyword: "abc" });
  expect(requests.get).toHaveBeenCalledWith("/datasets/scene-options", {
    redirectOnNotFound: false,
    params: {
      sceneId: 10,
      keyword: "abc",
      pageNo: 1,
      pageSize: 100,
    },
  });
  expect(options).toEqual([
    {
      value: 297,
      label: "安防监控 20/20",
      disabled: false,
      name: "安防监控",
      vectorGeneration: {
        jobId: 7301,
        status: "SUCCESS",
        finished: true,
        generatedCount: 20,
        failedCount: 0,
        totalCount: 20,
      },
    },
    {
      value: 298,
      label: "道路采集 15/20",
      disabled: true,
      name: "道路采集",
      vectorGeneration: {
        jobId: 7302,
        status: "PARTIAL_FAILED",
        finished: true,
        generatedCount: 15,
        failedCount: 5,
        totalCount: 20,
      },
    },
    {
      value: 299,
      label: "待初始化 0/0",
      disabled: true,
      name: "待初始化",
      vectorGeneration: null,
    },
  ]);
});
